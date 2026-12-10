/** @type {import('next').NextConfig} */
const nextConfig = {
  // Codecs audio WebAssembly utilisés par /api/previews : chargés tels quels par Node, sans bundling
  serverExternalPackages: ["mpg123-decoder", "wasm-media-encoders"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
