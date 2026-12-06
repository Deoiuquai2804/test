
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoading(false);

    if (error) {
      setError("Invalid email or password. Please try again.");
      setEmail("");
      setPassword("");
      setShowPassword(false);
      return;
    }

    setEmail("");
    setPassword("");

    router.replace("/");
    router.refresh();
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <div className="login-brand-mark">U</div>
          <div>
            <h1>UniManage</h1>
            <p>ACADEMIC ADMINISTRATION</p>
          </div>
        </div>

        <div className="login-heading">
          <div className="login-lock-icon">
            <LockKeyhole size={23} />
          </div>
          <h2>Welcome Back</h2>
          <p>Sign in to access your administration dashboard.</p>
        </div>

        <form
          onSubmit={handleLogin}
          className="login-form"
          autoComplete="off"
        >
          <label>
            Email Address
            <div className="login-input-wrapper">
              <Mail size={17} />
              <input
                type="email"
                name="unimanage-login-email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                required
              />
            </div>
          </label>

          <label>
            Password
            <div className="login-input-wrapper">
              <LockKeyhole size={17} />
              <input
                type={showPassword ? "text" : "password"}
                name="unimanage-login-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? (
                  <EyeOff size={17} />
                ) : (
                  <Eye size={17} />
                )}
              </button>
            </div>
          </label>

          {error && (
            <div className="login-error">{error}</div>
          )}

          <button
            type="submit"
            className="login-submit"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="login-footer">
          UniManage · Academic Administration System
        </p>
      </div>
    </main>
  );
}
