/** @type {import('next').NextConfig} */
const nextConfig = {
  // Dev is served on 127.0.0.1 (Spotify OAuth disallows "localhost" redirect URIs),
  // and Next blocks dev assets for origins other than localhost unless listed here.
  allowedDevOrigins: ['127.0.0.1'],
};

export default nextConfig;
