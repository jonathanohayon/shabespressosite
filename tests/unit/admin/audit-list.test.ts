import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import AuditList from "@/components/admin/AuditList";
import { createFakeAdminService } from "@/lib/admin/fake";

it("describes every kind of change in words", async () => {
  const service = createFakeAdminService(() => new Date("2026-12-22T10:00:00Z"));
  await service.saveProduct("soprano-shabespresso", {
    price: 310,
    sale: { price: 250, startsOn: "2026-12-25", endsOn: null },
    available: false,
    deliveryAbroad: null, deliveryAbroadUsd: null, customs: false,
  });
  const settings = await service.getSettings();
  await service.saveSettings({
    delivery: { israel: 40, international: 75 },
    customs: [{ country: "FR", duty: 2.7, vat: 20 }],
    pickupPoints: settings.pickupPoints.map((p, i) => ({ ...p, active: i > 0 })),
    orderCopyEmail: null,
    banner: { enabled: true, text: { fr: "Bonjour", en: "Hello", he: "שלום" } },
    tipsEmail: true,
    reviewEmail: false,
  });

  await service.setCancelled("SBFAKE0000", true);
  await service.recordPayment("SBFAKE0004", { transactionId: "408941655", sendDocuments: true });
  for (const id of ["SBFAKE0015", "SBFAKE0016"]) await service.refund(id, (await service.getOrder(id))!.total);

  const text = renderToStaticMarkup(createElement(AuditList, { entries: await service.listAudit() }))
    .replace(/<[^>]+>/g, "")
    .replace(/\s/g, " ");
  expect(text).toContain("Soprano Shabespresso, prix : 295 ₪ → 310 ₪");
  expect(text).toContain("promotion : aucune → 250 ₪ du 25 décembre 2026");
  expect(text).toContain("disponible : oui → non");
  expect(text).toContain("Réglages, frais de livraison : Israël 35 ₪, étranger 75 ₪ → Israël 40 ₪, étranger 75 ₪");
  expect(text).toMatch(/frais de douane : .*Suisse 0 % et TVA 8,1 %.* → .*Suisse aucun/);
  expect(text).not.toContain("France 2,7");
  expect(text).toContain("bandeau : masqué → « Bonjour »");
  expect(text).toContain("Commande SBFAKE0000, annulée : non → oui");
  expect(text).toContain("Commande SBFAKE0004, paiement enregistré à la main : non → oui");
  expect(text).toContain("Commande SBFAKE0015, remboursée : non → oui");
  expect(text).toContain("Commande SBFAKE0016, remboursée : non → à vérifier");
  expect(text).toContain("e-mail de conseils : désactivé → activé");
  expect(text).toContain("copie des commandes : shop@example.test → aucune");
  expect(text).toMatch(/points de retrait : [^→]+, [^→]+, [^→]+ → [^,]+, [^,]+/);
  expect(text).not.toMatch(/undefined|\[object/);
});
