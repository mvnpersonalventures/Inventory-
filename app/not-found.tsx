import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card text-center space-y-3">
      <h1 className="text-xl font-bold">Not found</h1>
      <Link href="/" className="btn-primary">Go home</Link>
    </div>
  );
}
