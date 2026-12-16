"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { App, Button, Flex, Input, Typography, theme } from "antd";
import { CopyOutlined, EllipsisOutlined, MailOutlined, ShareAltOutlined } from "@ant-design/icons";
import { siFacebook, siPinterest, siReddit, siTelegram, siWhatsapp, siX } from "simple-icons";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { HANDHELD } from "@/lib/install-gate";
import { previewImage, recipeShareLinks } from "@/lib/recipe-share";
import { recipeHref, type OwnRecipe } from "@/lib/recipes";
import { setRecipeShared } from "@/models/recipe-feed";

const SITES = [
  { id: "x", label: "X", icon: siX },
  { id: "facebook", label: "Facebook", icon: siFacebook },
  { id: "whatsapp", label: "WhatsApp", icon: siWhatsapp },
  { id: "telegram", label: "Telegram", icon: siTelegram },
  { id: "pinterest", label: "Pinterest", icon: siPinterest },
  { id: "reddit", label: "Reddit", icon: siReddit },
] as const;

function openPopup(event: MouseEvent, href: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || matchMedia(HANDHELD).matches) return;
  event.preventDefault();
  const left = window.screenX + Math.max(0, (window.outerWidth - 620) / 2);
  const top = window.screenY + Math.max(0, (window.outerHeight - 640) / 2);
  window.open(href, "_blank", `noopener,noreferrer,width=620,height=640,left=${Math.round(left)},top=${Math.round(top)}`);
}

function ShareOptions({ id, title, image }: { id: string; title: string; image: string | null }) {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const url = window.location.origin + recipeHref(id);
  const links: Record<string, string | undefined> = recipeShareLinks({ url, title, image: image && previewImage(image).url });
  const tile = { display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 8, minWidth: 0, padding: "12px 4px", border: 0, borderRadius: token.borderRadius, background: token.colorFillSecondary, color: token.colorText, font: "inherit", fontSize: 12, cursor: "pointer" };
  const glyph = (children: ReactNode) => <span aria-hidden style={{ display: "grid", placeItems: "center", height: 24, fontSize: 24 }}>{children}</span>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      message.success("Link copied.");
    } catch {
      message.error("Could not copy the link.");
    }
  }

  return (
    <Flex vertical gap={16}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
        {SITES.map(({ id: site, label, icon }) => {
          const href = links[site];
          return href && (
            <a key={site} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${label}`} onClick={(event) => openPopup(event, href)} style={tile}>
              {glyph(<svg viewBox="0 0 24 24" width={24} height={24} fill={site === "x" ? "currentColor" : `#${icon.hex}`}><path d={icon.path} /></svg>)}
              {label}
            </a>
          );
        })}
        <a href={links.email} aria-label="Share by email" style={tile}>{glyph(<MailOutlined />)}Email</a>
        {typeof navigator.share === "function" && <button type="button" aria-label="More ways to share" onClick={() => void navigator.share({ title, url }).catch(() => {})} style={tile}>{glyph(<EllipsisOutlined />)}More</button>}
      </div>
      <Flex gap={8}>
        <Input readOnly aria-label="Recipe link" value={url} onFocus={(event) => event.target.select()} style={{ minWidth: 0 }} />
        <Button type="primary" icon={<CopyOutlined />} onClick={() => void copy()}>Copy</Button>
      </Flex>
    </Flex>
  );
}

export function ShareRecipeButton({ id, title, image = null }: { id: string; title: string; image?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={<ShareAltOutlined />} onClick={() => setOpen(true)}>Share</Button>
      {open && <AppModal open title="Share recipe" footer={null} onCancel={() => setOpen(false)}><ShareOptions id={id} title={title} image={image} /></AppModal>}
    </>
  );
}

export function ShareOwnRecipeButton({ recipe }: { recipe: OwnRecipe }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function change(shared: boolean) {
    if (!user) return;
    setBusy(true);
    try {
      await setRecipeShared(user, recipe.id, shared);
      if (!shared) message.success("Sharing stopped. The link no longer works.");
    } catch {
      message.error(navigator.onLine ? "Could not change sharing. Try again." : "You're offline. Connect to change sharing.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button icon={<ShareAltOutlined />} onClick={() => setOpen(true)}>Share</Button>
      {open && (
        <AppModal open title="Share recipe" onCancel={() => setOpen(false)} footer={recipe.shared ? <Flex><Button danger loading={busy} onClick={() => void change(false)}>Stop sharing</Button></Flex> : <Flex justify="flex-end"><Button type="primary" loading={busy} onClick={() => void change(true)}>Create link</Button></Flex>}>
          <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
            {recipe.shared ? "Anyone with this link can view the recipe without signing in. Your edits show up there too." : `Only you can see this recipe. Creating a link lets anyone who has it view the recipe${recipe.note ? ", including your note," : ""} without signing in.`}
          </Typography.Paragraph>
          {recipe.shared && <ShareOptions id={recipe.id} title={recipe.title} image={null} />}
        </AppModal>
      )}
    </>
  );
}
