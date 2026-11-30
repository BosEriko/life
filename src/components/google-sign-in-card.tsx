"use client";

import { useEffect, useState } from "react";
import { App, Button, Card, Flex, Popconfirm, Switch, Typography } from "antd";
import { DisconnectOutlined, GoogleOutlined } from "@ant-design/icons";
import { FirebaseError } from "firebase/app";
import { useAuth } from "@/components/auth-provider";
import { useUnitsContext } from "@/components/units-provider";
import { saveGoogleSignIn } from "@/models/users/profile";

const DISMISSED = ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"];

function linkError(error: unknown) {
  if (!(error instanceof FirebaseError)) return "Could not connect Google. Try again.";
  if (error.code === "auth/credential-already-in-use" || error.code === "auth/email-already-in-use") return "That Google account already belongs to another Life Tracker account.";
  if (error.code === "auth/provider-already-linked") return "A Google account is already connected.";
  if (error.code === "auth/popup-blocked") return "Your browser blocked the Google popup. Allow popups and try again.";
  if (error.code === "auth/requires-recent-login") return "For your safety, sign out and sign in again before changing this.";
  return "Could not connect Google. Try again.";
}

export function GoogleSignInCard() {
  const { user, providers, linkGoogle, unlinkGoogle } = useAuth();
  const { profile, ready } = useUnitsContext();
  const { message } = App.useApp();
  const [session, setSession] = useState<string | null>(null);
  const [busy, setBusy] = useState<"link" | "unlink" | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void user.getIdTokenResult().then((result) => { if (active) setSession(result.signInProvider); }, () => {});
    return () => { active = false; };
  }, [user]);

  const google = providers.find((item) => item.providerId === "google.com");
  const hasPassword = providers.some((item) => item.providerId === "password");
  const viaGoogle = session === "google.com";

  async function connect() {
    setBusy("link");
    try {
      await linkGoogle();
      message.success("Google connected.");
    } catch (error) {
      if (!(error instanceof FirebaseError && DISMISSED.includes(error.code))) message.error(linkError(error));
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    setBusy("unlink");
    try {
      await unlinkGoogle();
      message.success("Google disconnected.");
    } catch (error) {
      message.error(linkError(error));
    } finally {
      setBusy(null);
    }
  }

  function toggle(enabled: boolean) {
    if (!user) return;
    void saveGoogleSignIn(user.uid, enabled).catch(() => message.error("Could not update Google sign-in."));
    message.success(enabled ? "You can now sign in with Google." : "Google sign-in is turned off.");
  }

  const lockReason = !hasPassword
    ? "Google is your only way to sign in, so it stays on."
    : viaGoogle
      ? "You signed in with Google. To change this, sign in with your email and password."
      : null;

  return (
    <Card size="small" title={<><GoogleOutlined style={{ marginRight: 8 }} />Google</>}>
      {google ? (
        <Flex vertical gap={14}>
          <Typography.Paragraph type="secondary" style={{ fontSize: 13, margin: 0 }}>
            Connected{google.email ? <> as <strong>{google.email}</strong></> : null}.
          </Typography.Paragraph>
          <Flex align="flex-start" justify="space-between" gap={12}>
            <div style={{ minWidth: 0 }}>
              <Typography.Text strong style={{ display: "block" }}>Allow signing in with Google</Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {lockReason ?? "When off, Google can't be used to sign in, even if someone gets into your Google account."}
              </Typography.Text>
            </div>
            <Switch aria-label="Allow signing in with Google" checked={!hasPassword || profile.googleSignIn} disabled={!ready || !!lockReason} onChange={toggle} style={{ flexShrink: 0 }} />
          </Flex>
          {hasPassword && (
            <Flex>
              <Popconfirm title="Disconnect Google?" description="You'll sign in with your email and password only." okText="Disconnect" onConfirm={disconnect}>
                <Button danger icon={<DisconnectOutlined />} loading={busy === "unlink"} disabled={busy !== null || viaGoogle}>Disconnect</Button>
              </Popconfirm>
            </Flex>
          )}
        </Flex>
      ) : (
        <Flex vertical gap={12}>
          <Typography.Paragraph type="secondary" style={{ fontSize: 13, margin: 0 }}>
            Connect your Google account to sign in with one tap. You can turn Google sign-in off anytime and keep using your email and password.
          </Typography.Paragraph>
          <Flex>
            <Button type="primary" icon={<GoogleOutlined />} loading={busy === "link"} disabled={busy !== null} onClick={connect}>Connect Google</Button>
          </Flex>
        </Flex>
      )}
    </Card>
  );
}
