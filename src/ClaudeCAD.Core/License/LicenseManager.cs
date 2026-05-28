using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using ClaudeCAD.Core.Logging;
using ClaudeCAD.Core.Storage;

namespace ClaudeCAD.Core.License;

public sealed class LicenseStatus
{
    [JsonPropertyName("isValid")]     public bool IsValid { get; init; }
    [JsonPropertyName("expiresAt")]   public DateTime? ExpiresAt { get; init; }
    [JsonPropertyName("plan")]        public string Plan { get; init; } = "";
    [JsonPropertyName("email")]       public string Email { get; init; } = "";
    [JsonPropertyName("key")]         public string Key { get; init; } = "";
    [JsonPropertyName("error")]       public string? Error { get; init; }
    [JsonPropertyName("daysLeft")]    public int? DaysLeft =>
        ExpiresAt.HasValue ? (int)(ExpiresAt.Value - DateTime.UtcNow).TotalDays : null;
}

public sealed class LicenseManager
{
    private static readonly Lazy<LicenseManager> _instance = new(() => new LicenseManager());
    public static LicenseManager Instance => _instance.Value;

    private const string LicenseServerBase = "https://license.claudecad.app";
    private const int OfflineGraceDays = 30;
    private const string LicenseKey_DB = "license_token";
    private const string LastCheckKey_DB = "license_last_check";

    private const string PublicKeyXml =
        "<RSAKeyValue>" +
        "<Modulus>REPLACE_WITH_REAL_PUBLIC_KEY_MODULUS_BASE64==</Modulus>" +
        "<Exponent>AQAB</Exponent>" +
        "</RSAKeyValue>";

    private LicenseStatus _current = new() { IsValid = false };
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromSeconds(10) };

    private LicenseManager() { }

    public bool IsValid => _current.IsValid;
    public LicenseStatus Current => _current;

    public void LoadCached()
    {
#if DEBUG
        _current = new LicenseStatus { IsValid = true, Plan = "dev", Email = "dev@local" };
        AppLogger.Info("License: DEBUG bypass active");
        return;
#endif
        var token = SettingsRepository.GetString(LicenseKey_DB, "");
        if (string.IsNullOrEmpty(token))
        {
            _current = new LicenseStatus { IsValid = false, Error = "No license found" };
            return;
        }

        var status = ValidateTokenLocally(token);
        _current = status;

        if (status.IsValid)
        {
            AppLogger.Info("License valid: {Plan} for {Email}, expires {Exp}",
                status.Plan, status.Email, status.ExpiresAt);

            var lastCheck = SettingsRepository.GetDateTime(LastCheckKey_DB);
            if (lastCheck == null || (DateTime.UtcNow - lastCheck.Value).TotalDays > OfflineGraceDays)
                _ = RevalidateOnlineAsync(token);
        }
        else
        {
            AppLogger.Warn("License invalid: {Err}", status.Error);
        }
    }

    public async Task<LicenseStatus> ActivateAsync(string key)
    {
        key = key.Trim().ToUpperInvariant();
        if (!LicenseKey.IsValidFormat(key))
            return new LicenseStatus { IsValid = false, Error = "Invalid key format. Expected: CCAD-XXXX-XXXX-XXXX-XXXX" };

        try
        {
            var machineId = GetMachineId();
            var body = JsonSerializer.Serialize(new { key, machineId, version = "1.0" });
            var response = await _http.PostAsync(
                $"{LicenseServerBase}/api/activate",
                new StringContent(body, Encoding.UTF8, "application/json"));

            if (!response.IsSuccessStatusCode)
            {
                var err = await response.Content.ReadAsStringAsync();
                return new LicenseStatus { IsValid = false, Error = $"Server error: {err}" };
            }

            var json = await response.Content.ReadAsStringAsync();
            var result = JsonSerializer.Deserialize<ActivationResponse>(json);
            if (result == null || string.IsNullOrEmpty(result.Token))
                return new LicenseStatus { IsValid = false, Error = "Empty activation response" };

            var status = ValidateTokenLocally(result.Token);
            if (!status.IsValid)
                return new LicenseStatus { IsValid = false, Error = "Token signature invalid" };

            SettingsRepository.Set(LicenseKey_DB, result.Token);
            SettingsRepository.Set(LastCheckKey_DB, DateTime.UtcNow.ToString("O"));
            _current = status;
            AppLogger.Info("License activated: {Plan}/{Email}", status.Plan, status.Email);
            return status;
        }
        catch (HttpRequestException ex)
        {
            AppLogger.Error(ex, "License server unreachable");
            return new LicenseStatus { IsValid = false, Error = "Cannot reach license server. Check internet connection." };
        }
        catch (Exception ex)
        {
            AppLogger.Error(ex, "Activation error");
            return new LicenseStatus { IsValid = false, Error = ex.Message };
        }
    }

    private async Task RevalidateOnlineAsync(string token)
    {
        try
        {
            var machineId = GetMachineId();
            var body = JsonSerializer.Serialize(new { token, machineId });
            var response = await _http.PostAsync(
                $"{LicenseServerBase}/api/validate",
                new StringContent(body, Encoding.UTF8, "application/json"));

            if (response.IsSuccessStatusCode)
            {
                SettingsRepository.Set(LastCheckKey_DB, DateTime.UtcNow.ToString("O"));
                AppLogger.Info("License re-validated online OK");
            }
            else
            {
                var err = await response.Content.ReadAsStringAsync();
                AppLogger.Warn("Online re-validation failed: {Err}", err);
            }
        }
        catch (Exception ex)
        {
            AppLogger.Warn("Online re-validation error (non-fatal): {Err}", ex.Message);
        }
    }

    private static LicenseStatus ValidateTokenLocally(string token)
    {
        var parts = token.Split('.');
        if (parts.Length != 2)
            return new LicenseStatus { IsValid = false, Error = "Malformed token" };

        try
        {
            var payloadBytes = Convert.FromBase64String(parts[0]);
            var signatureBytes = Convert.FromBase64String(parts[1]);

            using var rsa = RSA.Create();
            rsa.FromXmlString(PublicKeyXml);

            var isSignatureValid = rsa.VerifyData(
                payloadBytes, signatureBytes,
                HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);

            if (!isSignatureValid)
                return new LicenseStatus { IsValid = false, Error = "Signature verification failed" };

            var payload = JsonSerializer.Deserialize<LicensePayload>(
                Encoding.UTF8.GetString(payloadBytes));

            if (payload == null)
                return new LicenseStatus { IsValid = false, Error = "Cannot parse token payload" };

            if (payload.ExpiresAt < DateTime.UtcNow)
                return new LicenseStatus
                {
                    IsValid = false, Error = "License expired",
                    ExpiresAt = payload.ExpiresAt, Plan = payload.Plan, Email = payload.Email
                };

            return new LicenseStatus
            {
                IsValid = true, ExpiresAt = payload.ExpiresAt,
                Plan = payload.Plan, Email = payload.Email, Key = payload.Key
            };
        }
        catch (Exception ex)
        {
            return new LicenseStatus { IsValid = false, Error = $"Token parse error: {ex.Message}" };
        }
    }

    private static string GetMachineId()
    {
        var id = string.Join("-",
            Environment.MachineName,
            Environment.UserName,
            Environment.ProcessorCount);
        using var sha = SHA256.Create();
        var bytes = sha.ComputeHash(Encoding.UTF8.GetBytes(id));
        return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant().Substring(0, 16);
    }

    private sealed class ActivationResponse
    {
        [JsonPropertyName("token")] public string Token { get; init; } = "";
    }

    private sealed class LicensePayload
    {
        [JsonPropertyName("key")]       public string Key { get; init; } = "";
        [JsonPropertyName("email")]     public string Email { get; init; } = "";
        [JsonPropertyName("plan")]      public string Plan { get; init; } = "";
        [JsonPropertyName("expiresAt")] public DateTime ExpiresAt { get; init; }
        [JsonPropertyName("issuedAt")]  public DateTime IssuedAt { get; init; }
    }
}
