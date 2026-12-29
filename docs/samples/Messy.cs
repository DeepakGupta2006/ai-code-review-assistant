using System;
using System.Diagnostics;
using System.Security.Cryptography;

namespace Demo
{
    public class Messy
    {
        private const string ApiKey = "abcd-1234-secret";

        public int Score(int a, int b)
        {
            if (a > b && a > 10)
            {
                return a;
            }
            return b > 0 ? b : 0;
        }

        public void Run(string cmd)
        {
            try
            {
                Process.Start(cmd);
                var md5 = MD5.Create();
            }
            catch (Exception)
            {
            }
        }
    }
}
