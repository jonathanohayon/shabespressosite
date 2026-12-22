import { getTranslations } from "next-intl/server";
import { CONTACT_EMAIL, WHATSAPP_URL } from "./contact";

export async function ContactLinks() {
  const t = await getTranslations("InfoCommon");
  return (
    <div className="flex flex-col gap-3 pt-2 sm:flex-row">
      <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="btn-primary">{t("whatsapp")}</a>
      <a href={`mailto:${CONTACT_EMAIL}`} className="btn-secondary">{t("email")}</a>
    </div>
  );
}
