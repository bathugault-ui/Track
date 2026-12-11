/** @type {import('next').NextConfig} */
const nextConfig = {
  // Codecs audio WebAssembly utilisés par /api/previews : chargés tels quels par Node, sans bundling
  serverExternalPackages: ["mpg123-decoder", "wasm-media-encoders", "nodemailer"],
  images: {
    unoptimized: true,
  },
  // Ancienne adresse de l'application créateur : les liens déjà envoyés restent valides
  async redirects() {
    return [
      { source: "/studio", destination: "/dashboard", permanent: false },
      { source: "/studio/:path*", destination: "/dashboard/:path*", permanent: false },
    ];
  },
};

export default nextConfig;
