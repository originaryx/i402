export default function Home() {
  return (
    <main style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>i402 Next.js Example</h1>
      <p>
        This example demonstrates a protected API route using i402.
      </p>

      <h2>Try it</h2>
      <pre style={{ background: "#f4f4f4", padding: "1rem", borderRadius: "4px" }}>
        curl http://localhost:3001/api/report
      </pre>

      <p>You will receive a 402 response with an i402 payment requirement.</p>

      <h2>Endpoints</h2>
      <ul>
        <li>
          <code>GET /api/report</code> - Protected endpoint (returns 402 without valid proof)
        </li>
      </ul>

      <h2>Learn More</h2>
      <p>
        See the <a href="https://github.com/originaryx/i402">i402 documentation</a> for
        details on integrating payments.
      </p>
    </main>
  );
}
