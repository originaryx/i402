export const metadata = {
  title: "i402 Next.js Example",
  description: "Minimal Next.js API route example for i402",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
