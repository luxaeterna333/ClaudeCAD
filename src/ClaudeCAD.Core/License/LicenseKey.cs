using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;

namespace ClaudeCAD.Core.License;

public static class LicenseKey
{
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const string Prefix = "CCAD";

    public static bool IsValidFormat(string key)
    {
        if (string.IsNullOrWhiteSpace(key)) return false;
        var parts = key.Trim().ToUpperInvariant().Split('-');
        if (parts.Length != 5) return false;
        if (parts[0] != Prefix) return false;
        // parts[1..] → use skip instead of range syntax
        foreach (var p in parts.Skip(1))
        {
            if (p.Length != 4) return false;
            if (p.Any(c => Alphabet.IndexOf(c) < 0)) return false;
        }
        return true;
    }

    public static string Generate()
    {
        var seg1 = RandomSegment();
        var seg2 = RandomSegment();
        var seg3 = RandomSegment();
        var seg4 = ChecksumSegment(seg1, seg2, seg3);
        return $"{Prefix}-{seg1}-{seg2}-{seg3}-{seg4}";
    }

    private static string RandomSegment()
    {
        // RandomNumberGenerator.GetBytes(int) is .NET 6+; use Create() for Framework
        var bytes = new byte[4];
        using var rng = RandomNumberGenerator.Create();
        rng.GetBytes(bytes);
        return new string(bytes.Select(b => Alphabet[b % 32]).ToArray());
    }

    private static string ChecksumSegment(params string[] parts)
    {
        var combined = string.Concat(parts);
        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(Prefix));
        var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(combined));
        return new string(hash.Take(4).Select(b => Alphabet[b % 32]).ToArray());
    }
}
