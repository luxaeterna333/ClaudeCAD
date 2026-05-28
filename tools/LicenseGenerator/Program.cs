/**
 * ClaudeCAD License Key Generator CLI
 * Usage:
 *   ccad-keygen generate [--count N]   — generate N new keys (default 1)
 *   ccad-keygen bulk <emails.txt>       — generate one key per email line
 *   ccad-keygen validate <KEY>          — validate key format locally
 *
 * Generated keys are printed to stdout (copy into License Server DB via admin API).
 */

using System.Security.Cryptography;
using System.Text;

if (args.Length == 0) { ShowHelp(); return; }

switch (args[0].ToLower())
{
    case "generate":
        int count = args.Length > 2 && args[1] == "--count" ? int.Parse(args[2]) : 1;
        for (int i = 0; i < count; i++)
            Console.WriteLine(GenerateKey());
        break;

    case "bulk":
        if (args.Length < 2) { Console.Error.WriteLine("Usage: ccad-keygen bulk <emails.txt>"); return; }
        foreach (var line in File.ReadAllLines(args[1]))
        {
            var email = line.Trim();
            if (string.IsNullOrEmpty(email)) continue;
            Console.WriteLine($"{email}\t{GenerateKey()}");
        }
        break;

    case "validate":
        if (args.Length < 2) { Console.Error.WriteLine("Usage: ccad-keygen validate <KEY>"); return; }
        var key = args[1].Trim().ToUpperInvariant();
        if (IsValidFormat(key))
            Console.WriteLine($"✓ Valid format: {key}");
        else
            Console.WriteLine($"✗ Invalid format: {key}");
        break;

    default:
        ShowHelp();
        break;
}

static string GenerateKey()
{
    const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    static string RandomSeg()
    {
        var bytes = RandomNumberGenerator.GetBytes(4);
        return new string(bytes.Select(b => Alphabet[b % 32]).ToArray());
    }

    var s1 = RandomSeg();
    var s2 = RandomSeg();
    var s3 = RandomSeg();

    using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes("CCAD"));
    var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(s1 + s2 + s3));
    var s4 = new string(hash.Take(4).Select(b => Alphabet[b % 32]).ToArray());

    return $"CCAD-{s1}-{s2}-{s3}-{s4}";
}

static bool IsValidFormat(string key)
{
    const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var parts = key.Split('-');
    if (parts.Length != 5) return false;
    if (parts[0] != "CCAD") return false;
    foreach (var p in parts[1..])
    {
        if (p.Length != 4) return false;
        if (p.Any(c => !Alphabet.Contains(c))) return false;
    }
    return true;
}

static void ShowHelp()
{
    Console.WriteLine("""
        ClaudeCAD License Key Generator

        Commands:
          generate [--count N]     Generate N license keys (default: 1)
          bulk <emails.txt>        Generate one key per email in file (tab-separated output)
          validate <KEY>           Check key format locally

        Examples:
          ccad-keygen generate
          ccad-keygen generate --count 10
          ccad-keygen bulk customers.txt
          ccad-keygen validate CCAD-ABCD-EFGH-JKLM-NPQR

        Output keys should be registered via License Server admin API:
          curl -X POST http://your-server/api/keys \
               -H "Content-Type: application/json" \
               -H "X-Admin-Secret: YOUR_SECRET" \
               -d '{"email":"user@example.com","plan":"pro","daysValid":365}'
        """);
}
