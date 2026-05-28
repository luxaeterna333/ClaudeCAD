// Polyfills for C# 9+ features on .NET Framework 4.8

#if NETFRAMEWORK

namespace System.Runtime.CompilerServices
{
    internal static class IsExternalInit { }

    [AttributeUsage(AttributeTargets.Method, AllowMultiple = false)]
    internal sealed class ModuleInitializerAttribute : Attribute { }
}

#endif
