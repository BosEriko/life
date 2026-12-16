export const HANDHELD = "(hover: none) and (pointer: coarse)";
export const INSTALL_CHANGE = "life:install-change";
export const GATE_ATTRIBUTE = "data-install-gate";

export type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type InstallWindow = Window & { lifeInstall?: InstallEvent | null; lifeInstalled?: boolean };

export function isOpenPath(pathname: string) {
  return pathname.startsWith("/s/") || pathname.startsWith("/food/recipe/");
}

export const installGateScript = `try{var w=window,d=document.documentElement,n=navigator,s=matchMedia("(display-mode: standalone)").matches||n.standalone===true;if(!s&&matchMedia("${HANDHELD}").matches){if(location.pathname.indexOf("/s/")!==0&&location.pathname.indexOf("/food/recipe/")!==0)d.setAttribute("${GATE_ATTRIBUTE}","");addEventListener("beforeinstallprompt",function(e){e.preventDefault();w.lifeInstall=e;dispatchEvent(new Event("${INSTALL_CHANGE}"))});addEventListener("appinstalled",function(){w.lifeInstall=null;w.lifeInstalled=true;dispatchEvent(new Event("${INSTALL_CHANGE}"))})}}catch(e){}`;

export function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function needsInstallGate(pathname: string) {
  return !isStandalone() && matchMedia(HANDHELD).matches && !isOpenPath(pathname);
}

export function installEvent() {
  return (window as InstallWindow).lifeInstall ?? null;
}

export function takeInstallEvent() {
  const target = window as InstallWindow;
  const event = target.lifeInstall ?? null;
  target.lifeInstall = null;
  window.dispatchEvent(new Event(INSTALL_CHANGE));
  return event;
}

export function justInstalled() {
  return (window as InstallWindow).lifeInstalled === true;
}

export type Platform = "ios" | "android" | "in-app" | "other";

export function platform(): Platform {
  const agent = navigator.userAgent;
  if (/FBAN|FBAV|FB_IAB|Instagram|Line\/|Messenger|MicroMessenger|TikTok|Snapchat/i.test(agent)) return "in-app";
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(agent)) return "android";
  return "other";
}
