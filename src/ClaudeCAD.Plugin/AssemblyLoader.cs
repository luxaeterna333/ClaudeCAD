using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;

namespace ClaudeCAD.Plugin;

internal static class AssemblyLoader
{
    [ModuleInitializer]
    internal static void Init()
    {
        var dir = Path.GetDirectoryName(typeof(AssemblyLoader).Assembly.Location);
        if (dir == null) return;

        AppDomain.CurrentDomain.AssemblyResolve += (_, args) =>
        {
            var name = new AssemblyName(args.Name).Name;
            var path = Path.Combine(dir, name + ".dll");
            return File.Exists(path) ? Assembly.LoadFrom(path) : null;
        };
    }
}
