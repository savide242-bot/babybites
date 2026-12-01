export interface EmailFeatureItem {
  icon: string;
  title: string;
  desc: string;
}

export interface BabyBitesEmailOptions {
  preheader: string;
  eyebrow: string;
  headline: string;
  introHtml: string;
  appUrl?: string;
  callout?: {
    title: string;
    bodyHtml: string;
    tone?: "botanical" | "warm";
  };
  planBadge?: {
    label: string;
    value: string;
  };
  credentials?: {
    title: string;
    email: string;
    password?: string;
    passwordNote?: string;
  };
  cta: {
    label: string;
    url: string;
  };
  featuresTitle?: string;
  features?: EmailFeatureItem[];
  stepsTitle?: string;
  steps?: string[];
  closingHtml?: string;
  footerNote: string;
}

export function renderBabyBitesEmail(opts: BabyBitesEmailOptions): string {
  const appUrl = opts.appUrl || "https://app.babybites.space";
  const logoUrl = `${appUrl}/icon-192.png`;

  const calloutHtml = opts.callout
    ? (() => {
        const isWarm = opts.callout.tone === "warm";
        const bg = isWarm ? "#FDF8F1" : "#F3F8F5";
        const border = isWarm ? "#EEDCC4" : "#CCE0D3";
        const accent = isWarm ? "#D48453" : "#184D30";
        const titleColor = isWarm ? "#8A461C" : "#144229";
        return `
          <tr>
            <td style="padding: 0 0 22px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${bg}" style="background-color: ${bg}; border: 1px solid ${border}; border-left: 4px solid ${accent}; border-radius: 14px;">
                <tr>
                  <td style="padding: 18px 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                    <div style="font-size: 13px; font-weight: 700; color: ${titleColor}; letter-spacing: 0.2px; margin: 0 0 6px 0;">
                      ${opts.callout.title}
                    </div>
                    <div style="font-size: 14px; line-height: 1.65; color: #36453D; margin: 0;">
                      ${opts.callout.bodyHtml}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`;
      })()
    : "";

  const planBadgeHtml = opts.planBadge
    ? `
          <tr>
            <td style="padding: 0 0 18px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FAF7F0" style="background-color: #FAF7F0; border: 1px solid #EAE2D3; border-radius: 14px;">
                <tr>
                  <td style="padding: 14px 18px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="left" style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #6B7B72;">
                          ${opts.planBadge.label}
                        </td>
                        <td align="right" style="font-size: 13px; font-weight: 800; color: #184D30;">
                          ${opts.planBadge.value}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
    : "";

  const credentialsHtml = opts.credentials
    ? `
          <tr>
            <td style="padding: 0 0 26px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#EFF6F1" style="background-color: #EFF6F1; border: 1px solid #C8DED0; border-radius: 18px;">
                <tr>
                  <td style="padding: 22px 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                    <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #184D30; margin: 0 0 14px 0;">
                      ${opts.credentials.title}
                    </div>

                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background-color: #FFFFFF; border: 1px solid #D5E6DC; border-radius: 12px; margin-bottom: 10px;">
                      <tr>
                        <td style="padding: 13px 16px;">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #6B7B72; margin: 0 0 4px 0;">
                            Login Email
                          </div>
                          <div style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 14px; font-weight: 700; color: #143D26; word-break: break-all;">
                            ${opts.credentials.email}
                          </div>
                        </td>
                      </tr>
                    </table>

                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background-color: #FFFFFF; border: 1px solid #D5E6DC; border-radius: 12px;">
                      <tr>
                        <td style="padding: 13px 16px;">
                          <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #6B7B72; margin: 0 0 6px 0;">
                            ${opts.credentials.password ? "Temporary Password" : "Password"}
                          </div>
                          ${
                            opts.credentials.password
                              ? `<span style="display: inline-block; font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 17px; font-weight: 800; letter-spacing: 0.8px; color: #143D26; background-color: #FAF7F0; border: 1px solid #E5DEC9; border-radius: 8px; padding: 6px 12px;">${opts.credentials.password}</span>`
                              : `<div style="font-size: 14px; font-weight: 700; color: #143D26;">${opts.credentials.passwordNote || "Your existing account password"}</div>`
                          }
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
    : "";

  const featuresHtml =
    opts.features && opts.features.length > 0
      ? `
          <tr>
            <td style="padding: 6px 0 24px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FAF7F0" style="background-color: #FAF7F0; border: 1px solid #EAE2D3; border-radius: 18px;">
                <tr>
                  <td style="padding: 22px 20px 14px 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                    <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.9px; color: #184D30; margin: 0 0 14px 0;">
                      ${opts.featuresTitle || "What's Waiting For You Inside"}
                    </div>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      ${opts.features
                        .map(
                          (f) => `
                      <tr>
                        <td valign="top" width="38" style="padding: 0 0 12px 0;">
                          <table role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="#E8F2EC" style="background-color: #E8F2EC; border-radius: 10px; width: 30px; height: 30px;">
                            <tr>
                              <td align="center" valign="middle" style="font-size: 15px; line-height: 30px; width: 30px; height: 30px;">
                                ${f.icon}
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td valign="top" style="padding: 1px 0 12px 10px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                          <div style="font-size: 14px; font-weight: 700; color: #162B1F; line-height: 1.35;">${f.title}</div>
                          <div style="font-size: 13px; color: #52635A; line-height: 1.5; margin-top: 2px;">${f.desc}</div>
                        </td>
                      </tr>`
                        )
                        .join("")}
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
      : "";

  const stepsHtml =
    opts.steps && opts.steps.length > 0
      ? `
          <tr>
            <td style="padding: 0 0 24px 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FAF7F0" style="background-color: #FAF7F0; border: 1px solid #EAE2D3; border-radius: 18px;">
                <tr>
                  <td style="padding: 20px 22px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
                    <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; color: #184D30; margin: 0 0 12px 0;">
                      ${opts.stepsTitle || "How to Get Started"}
                    </div>
                    ${opts.steps
                      .map(
                        (step, idx) => `
                    <div style="font-size: 13px; line-height: 1.6; color: #36453D; margin: 0 0 7px 0;">
                      <strong style="color: #184D30;">${idx + 1}.</strong> ${step}
                    </div>`
                      )
                      .join("")}
                  </td>
                </tr>
              </table>
            </td>
          </tr>`
      : "";

  const closingHtml = opts.closingHtml
    ? `
          <tr>
            <td style="padding: 4px 0 0 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 14px; line-height: 1.65; color: #4A5A52;">
              ${opts.closingHtml}
            </td>
          </tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />
    <title>${opts.headline}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #F4EFE6; -webkit-font-smoothing: antialiased;">
    <!-- Hidden Preheader -->
    <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; color: transparent; mso-hide: all;">
      ${opts.preheader}
    </div>

    <!-- Outer Wrapper -->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F4EFE6" style="background-color: #F4EFE6;">
      <tr>
        <td align="center" style="padding: 32px 14px;">
          <!-- Main Card Container -->
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="max-width: 580px; width: 100%; background-color: #FFFFFF; border: 1px solid #E5DDD0; border-radius: 26px; overflow: hidden;">
            
            <!-- Solid Botanical Forest Hero Header (Bulletproof contrast in Gmail & Apple Mail) -->
            <tr>
              <td align="center" bgcolor="#184D30" style="background-color: #184D30; padding: 36px 28px 30px 28px;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                  <tr>
                    <td align="center" style="padding: 0 0 14px 0;">
                      <img src="${logoUrl}" width="64" height="64" alt="BabyBites" style="display: block; width: 64px; height: 64px; border-radius: 50%; border: 3px solid #EAB48E; background-color: #FAF7F0;" />
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding: 0 0 12px 0;">
                      <span style="display: inline-block; background-color: #266944; border: 1px solid #3C845D; color: #ECF7F0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2px; padding: 5px 14px; border-radius: 999px;">
                        ${opts.eyebrow}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="font-family: Georgia, 'Times New Roman', serif; font-size: 32px; font-weight: 700; color: #FFFFFF; letter-spacing: -0.4px; line-height: 1.15;">
                      BabyBites
                    </td>
                  </tr>
                  <tr>
                    <td align="center" style="padding-top: 6px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 13px; color: #CBE4D5; line-height: 1.4;">
                      Nourishing meals &amp; baby-led weaning for happy little ones
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Warm Terracotta-Gold Accent Strip -->
            <tr>
              <td bgcolor="#E3A578" height="4" style="background-color: #E3A578; height: 4px; line-height: 4px; font-size: 1px;">&nbsp;</td>
            </tr>

            <!-- Body Content -->
            <tr>
              <td bgcolor="#FFFFFF" style="background-color: #FFFFFF; padding: 36px 30px 32px 30px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="padding: 0 0 14px 0; font-family: Georgia, 'Times New Roman', serif; font-size: 25px; font-weight: 700; color: #162B1F; line-height: 1.25;">
                      ${opts.headline}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding: 0 0 22px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 15px; line-height: 1.7; color: #3C4D44;">
                      ${opts.introHtml}
                    </td>
                  </tr>

                  ${calloutHtml}
                  ${planBadgeHtml}
                  ${credentialsHtml}

                  <!-- Primary CTA Button -->
                  <tr>
                    <td align="center" style="padding: 4px 0 28px 0;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                        <tr>
                          <td align="center" bgcolor="#184D30" style="background-color: #184D30; border-radius: 999px;">
                            <a href="${opts.cta.url}" target="_blank" style="display: inline-block; padding: 16px 38px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 15px; font-weight: 700; color: #FFFFFF; text-decoration: none; border-radius: 999px;">
                              ${opts.cta.label}
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>

                  ${featuresHtml}
                  ${stepsHtml}
                  ${closingHtml}
                </table>
              </td>
            </tr>

            <!-- Soft Botanical Footer -->
            <tr>
              <td align="center" bgcolor="#FAF7F0" style="background-color: #FAF7F0; border-top: 1px solid #ECE5D8; padding: 24px 28px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 12px; line-height: 1.6; color: #6B7B72;">
                <strong style="color: #184D30;">BabyBites</strong> &bull; Pediatric Nutrition &amp; Homemade Baby Weaning Platform<br />
                ${opts.footerNote}<br />
                <a href="${appUrl}" target="_blank" style="color: #184D30; text-decoration: underline; font-weight: 600;">app.babybites.space</a>
              </td>
            </tr>

          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
