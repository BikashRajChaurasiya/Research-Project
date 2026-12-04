export default function SiteFooter() {
  return (
    <footer
      className="w-full border-t mt-auto"
      style={{ borderColor: "var(--border, #e5e7eb)", background: "#fafafa" }}
    >
      <div
        className="max-w-6xl mx-auto px-6 py-6 flex flex-col md:flex-row items-center justify-between gap-4 text-sm"
        style={{ color: "#6b7280" }}
      >
        <div className="flex flex-col md:flex-row items-center gap-2 md:gap-4">
          <span>
            © {new Date().getFullYear()} LitReview. All rights reserved.
          </span>
        </div>
        <span>AI-assisted research workspace</span>
      </div>
    </footer>
  );
}
