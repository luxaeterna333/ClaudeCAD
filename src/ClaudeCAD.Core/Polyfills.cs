// Polyfills for C# 9+ features on .NET Framework 4.8

#if NETFRAMEWORK

namespace System.Runtime.CompilerServices
{
    // Required for 'init' property setters and 'record' types
    internal static class IsExternalInit { }
}

#endif
