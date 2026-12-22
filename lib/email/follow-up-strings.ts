/** Copy of the e-mails sent after a purchase, and of the page that stops them. */

import type { Locale } from "@/config/locales";

export type FollowUpStrings = {
  greeting: string;
  signature: string;
  why: string;
  unsubscribe: string;
  tips: {
    subject: string;
    preheader: string;
    intro: string[];
    coffeeTitle: string;
    tsometTitle: string;
    moreTitle: string;
    help: string;
  };
  /** Asks for an honest opinion, never a good one, and offers nothing for it. */
  review: { subject: string; preheader: string; body: string[] };
  page: { title: string; working: string; button: string; done: string; orders: string; failed: string };
};

export const FOLLOW_UP_STRINGS: Record<Locale, FollowUpStrings> = {
  fr: {
    greeting: "Bonjour {name},",
    signature: "L’équipe Shabespresso",
    why: "Vous recevez cet e-mail parce que vous avez acheté une machine sur notre site.",
    unsubscribe: "Ne plus recevoir ces e-mails",
    tips: {
      subject: "Bien utiliser votre machine Shabespresso",
      preheader: "Les étapes, le café à choisir et l’usage pendant Shabbat.",
      intro: [
        "Voici l’essentiel pour préparer votre espresso.",
        "Si votre machine n’est pas encore arrivée, gardez cet e-mail pour plus tard.",
      ],
      coffeeTitle: "Quel café utiliser",
      tsometTitle: "Baryton : conditions de Tsomet pour Shabbat (texte complet sur le certificat)",
      moreTitle: "Tout savoir sur votre machine",
      help: "Une question, ou une machine qui n’est pas arrivée ? Répondez simplement à cet e-mail.",
    },
    review: {
      subject: "Que pensez-vous de votre machine Shabespresso ?",
      preheader: "Votre avis sincère nous aide, bon ou mauvais.",
      body: [
        "Vous avez votre machine depuis quelque temps. Qu’en pensez-vous ?",
        "Dites-nous sincèrement ce qui vous plaît et ce qui vous déplaît : les deux nous sont utiles. Il suffit de répondre à cet e-mail, même en une phrase.",
        "Nous ne publierons rien de votre réponse sans votre accord.",
        "Si votre machine a un problème, ou si elle n’est pas arrivée, dites-le-nous aussi : nous nous en occuperons.",
      ],
    },
    page: {
      title: "Désinscription",
      working: "Un instant…",
      button: "Me désinscrire",
      done: "C’est fait. Vous ne recevrez plus nos conseils, nos demandes d’avis ni nos offres.",
      orders: "Si vous passez une commande, vous recevrez toujours sa confirmation.",
      failed: "La désinscription n’a pas pu être enregistrée. Réessayez dans quelques minutes.",
    },
  },
  en: {
    greeting: "Hello {name},",
    signature: "The Shabespresso team",
    why: "You are receiving this e-mail because you bought a machine on our site.",
    unsubscribe: "Stop receiving these e-mails",
    tips: {
      subject: "Getting the best from your Shabespresso machine",
      preheader: "The steps, which coffee to use, and use on Shabbat.",
      intro: [
        "Here is what you need to know to make your espresso.",
        "If your machine has not arrived yet, keep this e-mail for later.",
      ],
      coffeeTitle: "Which coffee to use",
      tsometTitle: "Baryton: Tsomet’s conditions for Shabbat (full text on the certificate)",
      moreTitle: "More about your machine",
      help: "A question, or a machine that has not arrived? Just reply to this e-mail.",
    },
    review: {
      subject: "What do you think of your Shabespresso machine?",
      preheader: "Your honest opinion helps us, good or bad.",
      body: [
        "You have had your machine for a little while. What do you think of it?",
        "Tell us honestly what you like and what you do not: both are useful to us. Just reply to this e-mail, even in one sentence.",
        "We will not publish any of your reply without your agreement.",
        "If something is wrong with your machine, or it has not arrived, tell us that too: we will take care of it.",
      ],
    },
    page: {
      title: "Unsubscribe",
      working: "One moment…",
      button: "Unsubscribe",
      done: "Done. You will no longer receive our tips, review requests or offers.",
      orders: "If you place an order, you will still receive its confirmation.",
      failed: "We could not save your request. Please try again in a few minutes.",
    },
  },
  he: {
    greeting: "שלום {name},",
    signature: "צוות Shabespresso",
    why: "קיבלתם את המייל הזה כי רכשתם מכונה באתר שלנו.",
    unsubscribe: "להפסקת קבלת המיילים האלה",
    tips: {
      subject: "איך להפיק את המיטב ממכונת Shabespresso שלכם",
      preheader: "השלבים, איזה קפה לבחור והשימוש בשבת.",
      intro: [
        "הנה כל מה שצריך לדעת כדי להכין אספרסו.",
        "אם המכונה עדיין לא הגיעה, שמרו את המייל הזה להמשך.",
      ],
      coffeeTitle: "באיזה קפה להשתמש",
      tsometTitle: "Baryton: תנאי צומת לשימוש בשבת (הנוסח המלא באישור)",
      moreTitle: "עוד על המכונה שלכם",
      help: "יש לכם שאלה, או שהמכונה לא הגיעה? פשוט השיבו למייל הזה.",
    },
    review: {
      subject: "מה דעתכם על מכונת Shabespresso שלכם?",
      preheader: "דעתכם הכנה עוזרת לנו, טובה או לא.",
      body: [
        "המכונה אצלכם כבר זמן מה. מה דעתכם עליה?",
        "ספרו לנו בכנות מה אהבתם ומה לא: שני הדברים מועילים לנו. פשוט השיבו למייל הזה, אפילו במשפט אחד.",
        "לא נפרסם דבר מהתשובה שלכם בלי הסכמתכם.",
        "אם יש בעיה במכונה, או שהיא לא הגיעה, ספרו לנו גם על כך ונטפל בזה.",
      ],
    },
    page: {
      title: "הסרה מרשימת התפוצה",
      working: "רק רגע…",
      button: "להסרה",
      done: "בוצע. לא תקבלו מאיתנו עוד טיפים, בקשות לחוות דעת או מבצעים.",
      orders: "אם תבצעו הזמנה, עדיין תקבלו את אישור ההזמנה.",
      failed: "לא הצלחנו לשמור את הבקשה. נסו שוב בעוד כמה דקות.",
    },
  },
};
