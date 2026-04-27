import Link from "next/link";

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason = "unknown" } = await searchParams;
  return (
    <div className="mx-auto max-w-sm pt-16 text-center">
      <h1 className="text-2xl font-semibold mb-2">Sign-in error</h1>
      <p className="text-muted mb-6">
        Something went wrong while signing you in (<code>{reason}</code>).
      </p>
      <Link className="btn-primary" href="/sign-in">
        Try again
      </Link>
    </div>
  );
}
