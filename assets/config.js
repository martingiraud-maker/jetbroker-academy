/* =====================================================================
   JETBROKER ACADEMY · RÉGLAGES DU SITE
   C'est le SEUL fichier à modifier pour compléter le site.
   Remplis les valeurs entre guillemets, enregistre, puis remets le dossier
   en ligne. Une valeur vide "" = le site affiche un texte neutre à la place.
   ===================================================================== */
window.JBA = {

  // E-mail de contact affiché sur le site. Ex. : "contact@jetbrokeracademy.com"
  email: "",

  // Date de démarrage de la cohorte 01, en toutes lettres. Ex. : "12 janvier 2027"
  cohorte: "",

  // Liens de tes comptes (adresse complète). Vide = le lien est masqué.
  instagram: "",   // ex. "https://www.instagram.com/jetbroker.academy"
  linkedin: "",    // ex. "https://www.linkedin.com/company/jetbroker-academy"
  tiktok: "",      // ex. "https://www.tiktok.com/@jetbroker.academy"

  // Ta photo : dépose le fichier dans le dossier assets/ puis écris son nom.
  // Ex. : "assets/martin.jpg"  (format portrait, 1200 px de haut minimum)
  photo: "",

  // Virement bancaire : ton IBAN s'affiche quand un élève clique sur une offre.
  // Ex. : iban: "PT50 0000 0000 0000 0000 0000 0", bic: "XXXXPTPL"
  iban: "",
  bic: "",
  titulaire: "Martin Giraud - Aviation, Unipessoal Lda",

  // Liens de paiement par carte (Stripe, Gumroad…), un par offre. Optionnel :
  // Ex. : "https://buy.stripe.com/…". Vide = seul le virement est proposé.
  paiement: {
    kit: "",
    essentiel: "",
    pro: "",
    signature: "contact.html?sujet=signature"   // déjà actif : mène au formulaire de candidature. Remplace par ton agenda (Calendly…) si tu veux
  }
};

/* Destination du formulaire (relais FormSubmit, adresse non affichée). */
window.JBA.formulaire = "bWFydGluLmdpcmF1ZEBpY2xvdWQuY29t";
