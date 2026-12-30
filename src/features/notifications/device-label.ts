/** "Android, Chrome 131", a partir del `user-agent`. Puro: lo usan la pantalla y el servidor. */
export function deviceLabel(ua: string): string {
  const os = /android/i.test(ua) ? "Android" : /iphone|ipad|ipod/i.test(ua) ? "iPhone" : /mac os/i.test(ua) ? "Mac" : /windows/i.test(ua) ? "Windows" : /linux/i.test(ua) ? "Linux" : null;
  const browsers: [string, RegExp][] = [
    ["Edge", /edg\w*\/(\d+)/i],
    ["Samsung Internet", /samsungbrowser\/(\d+)/i],
    ["Firefox", /(?:firefox|fxios)\/(\d+)/i],
    ["Chrome", /(?:chrome|crios)\/(\d+)/i],
    ["Safari", /version\/(\d+)[\d.]* .*safari/i],
  ];
  const hit = browsers.flatMap(([name, re]) => {
    const m = re.exec(ua);
    return m ? [`${name} ${m[1]}`] : [];
  })[0];
  return [os, hit].filter(Boolean).join(", ") || "No lo sabemos";
}
