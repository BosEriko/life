import type { NextConfig } from "next";

const LINK_PREVIEW: { type: "header"; key: string; value: string }[] = [
  { type: "header", key: "user-agent", value: "(?:WhatsApp/.*|.*(?:facebookexternalhit|Facebot|meta-externalagent|Twitterbot|TelegramBot|Pinterestbot|Pinterest/0|redditbot|LinkedInBot|Slackbot|Slack-ImgProxy|Discordbot|SkypeUriPreview|Iframely|Embedly|Bluesky Cardyb|Mastodon/|vkShare).*)" },
];

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/food/recipe/:id", has: LINK_PREVIEW, destination: "/api/recipes/:id/preview" },
      { source: "/food/recipe/:id/:tab(cook|nutrition|about)", has: LINK_PREVIEW, destination: "/api/recipes/:id/preview" },
      { source: "/food/recipe/:id", destination: "/food/recipe" },
      { source: "/food/recipe/:id/:tab(cook|nutrition|about)", destination: "/food/recipe" },
    ];
  },
  async redirects() {
    return [
      { source: "/journal", destination: "/journal/notes", permanent: true },
      { source: "/finance", destination: "/finance/dashboard", permanent: true },
      { source: "/personal", destination: "/personal/details", permanent: true },
      { source: "/profile", destination: "/personal/details", permanent: true },
      { source: "/profile/:page", destination: "/personal/:page", permanent: true },
    ];
  },
};

export default nextConfig;
