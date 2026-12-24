using System;
using System.Text;
using System.Security.Cryptography;

class Program {
    static void Main(string[] args) {
        if (args.Length == 0) return;
        try {
            byte[] encrypted = Convert.FromBase64String(args[0]);
            byte[] decrypted = ProtectedData.Unprotect(encrypted, null, DataProtectionScope.CurrentUser);
            Console.Write(Convert.ToBase64String(decrypted));
        } catch (Exception e) {
            Console.Error.Write(e.Message);
            Environment.Exit(1);
        }
    }
}
