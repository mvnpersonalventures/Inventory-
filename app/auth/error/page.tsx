import Link from "next/link";

export default function AuthErrorPage() {
  return (
    <div className="mx-auto max-w-sm pt-16 text-center">
      <h1 className="text-2xl font-semibold mb-2">That link didn&apos;t work</h1>
      <p className="text-muted mb-6">
        That sign-in link has expired or was already used. Ask for a new code.
      </p>
      <Link className="btn-primary" href="/sign-in">
        Try again
      </Link>
    </div>
  );
}
