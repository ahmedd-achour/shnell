/**
 * Shnell privacy policy, English and French. The same text ships in both
 * mobile apps (ARB keys introHeading/introBody … driverPerformanceBody, also
 * in Arabic) — change all three together. Facts checked against the code on
 * 2026-12-08.
 *
 * Bodies use a tiny markdown subset rendered by the component:
 *   **bold**, "- " bullet lists, "1." numbered lists, blank-line paragraphs,
 *   bare URLs and e-mails become links.
 */
export interface PolicySection { h: string; b: string; }
export interface PolicyLang { title: string; updated: string; sections: PolicySection[]; }

const EN: PolicyLang = {
  title: 'Privacy Policy',
  updated: 'This policy was last updated on 8 December 2026.',
  sections: [
    {
      h: '1. Who we are',
      b: `Shnell Logistics ("Shnell", "we") runs the Shnell app for customers, the Shnell Driver app for drivers, Shnell Business for companies, and the website. Shnell connects people and companies who need goods moved (freight, house moves, parcels, towing) with independent drivers who own a vehicle.

This policy explains what personal data we collect, why, who sees it, how long we keep it, and your rights. It applies to all three apps and the website.

**Contact**: Shnell Logistics, Ben Arous, Tunis, Tunisia · shnellservices@gmail.com

We follow the Tunisian law on personal data protection (Organic Law n° 2004-63) and, for users in the European Union, the GDPR. If we change this policy in a way that matters, we tell you in the app before it applies.`,
    },
    {
      h: '2. Data we collect',
      b: `**Everyone**
- **Account**: your name, phone number, e-mail address and profile photo. You sign in with Google or Apple; your phone number is confirmed with a code sent by WhatsApp. We do not use passwords for customers or drivers.
- **Trips**: pickup and delivery addresses, date and time, what you send (items, weight, photos you add, notes), the name and phone number of each recipient, prices, offers and trip status.
- **Messages and calls**: messages you send in the in-app chat, and a record of each in-app call (who called whom, when, how long, the result). **Calls are not recorded.**
- **Ratings and reliability**: the ratings you give and receive, and your cancellations with their reasons.
- **Device**: notification tokens, app version, language, an identifier for each installed app (to ring the right phone for a call), crash reports, and whether our notifications can still be delivered (which tells us the app was uninstalled).

**Customers**
- Your location when you choose "use my position" for a pickup.

**Drivers**
- **Identity**: photos of both sides of your ID card (or residence permit) and of your driving licence.
- **Vehicle**: photos of your vehicle, its registration card (carte grise) and plate, its type and capacity.
- **Location**: your precise GPS position while you are online or on a trip, **including when the app is in the background or the screen is off**. You are told this and asked to agree before we ask for the permission. Going offline stops it.
- **Earnings**: your balance, commissions and top-ups.

**Companies (Shnell Business)**
- Company name, contact person, tax and registration details, and the drivers of your fleet.`,
    },
    {
      h: '3. How we use your data',
      b: `- **To run trips**: find drivers near a pickup with a suitable vehicle, price trips, send offers, show live tracking, plan stops, and close the trip.
- **To verify drivers**: check that documents are genuine, belong to the same person, are not expired, and that the vehicle matches its papers (see section 13).
- **To keep the service fair**: count cancellations, apply the rules in sections 11 and 12, and check a driver's position when they report a customer absent at the pickup.
- **To contact you**: trip notifications, call rings, login codes by WhatsApp, and service messages. With the option switched on by Shnell, drivers who are offline may also get a WhatsApp message about a job near them.
- **To bill**: compute the Shnell commission and keep the accounting records the law requires.
- **To fix problems and protect the service**: crash reports, fraud and abuse checks, and support.

We do **not** sell your data, show advertising, or use advertising or analytics trackers in the apps.`,
    },
    {
      h: '4. Who sees your data',
      b: `**Between users of a trip**
- **The customer sees** the driver's name, photo, rating, vehicle and, during the trip only, the driver's live position.
- **The driver sees** the customer's name and rating, the trip addresses and load details, and the recipient's name and phone for each stop.
- **Phone numbers**: customers and drivers talk through the in-app chat and calls; the Shnell app does not show the driver's phone number. On trips booked by a company through Shnell Business, or booked on our website (where there is no app to ring), the customer and the driver can see each other's number. A website booking always needs a phone number confirmed by a WhatsApp code.
- **Shared loads**: when several customers share one truck, each customer sees only their own pickup and delivery points, never the other customers' addresses.
- **Companies** see the trips they booked and, for those trips, their drivers' live position.

**Drivers' documents** (ID, licence, registration card) are seen only by Shnell's verification team. They are never shown to customers.

**Service providers** that run parts of the service for us (section 8), only for that purpose.

**Authorities**, when the law requires it, or to protect someone's safety or prevent fraud.`,
    },
    {
      h: '5. Security',
      b: `- All traffic between the apps and our servers is encrypted (HTTPS/TLS). Data is stored on Google Cloud, encrypted at rest.
- Database rules decide who can read each record: you can only read your own data and the trips you take part in. Balances, ratings, verification results, cancellation scores and suspensions can only be written by our servers, never by an app.
- Call tokens are issued by our server for each call and expire.
- Only authorised Shnell staff can open the admin console; sensitive admin actions are logged.

No system is perfect. If a breach affects your data, we will tell you and the authority as the law requires.`,
    },
    {
      h: '6. How long we keep data',
      b: `- **Account and profile**: while your account is open.
- **Trips, prices, commissions and balance movements**: kept after the trip for the period accounting and tax law requires (up to 10 years), even if you delete your account.
- **Chat messages and call records**: kept with the trip they belong to. The chat closes when the trip ends.
- **Driver location**: we keep only your **latest** position, which is replaced as you move. We do not keep a history of where you drove; a trip keeps only its pickup and delivery points.
- **Drivers' documents**: while your account is open, then deleted.
- **Cancellation records**: kept to compute reliability (sections 11 and 12).

**Deleting your account**: in the app, Settings › Delete account, or by e-mail to shnellservices@gmail.com. We delete your account and personal data within 30 days, except the records the law makes us keep. Backups are erased within 90 days.`,
    },
    {
      h: '7. Your rights',
      b: `You can ask us at any time to:
- **access** the data we hold about you, or receive a copy in a common format;
- **correct** data that is wrong (you can also edit your profile in the app);
- **delete** your data (section 6);
- **object** to a use of your data, or ask us to limit it;
- **have a person review** an automatic decision about you (section 13).

Write to shnellservices@gmail.com from the e-mail or phone number on your account. We answer within 30 days and may ask you to confirm your identity.

You can withdraw a permission (location, notifications, camera, microphone) at any time in your phone's settings; some features then stop working.

If you think we misuse your data, you can complain to the Tunisian authority INPDP (www.inpdp.tn) or, in the EU, to your country's data protection authority.`,
    },
    {
      h: '8. Service providers',
      b: `We use these providers, each only for the service named:
- **Google Firebase** (Google Cloud): sign-in, database, file storage, server functions, notifications, crash reports and website hosting.
- **Google Maps Platform**: maps, address search, routes and distances in the apps.
- **Google Gemini** (AI): reading driver documents and vehicle photos to check them (section 13), and helping our team answer questions about operations.
- **Google Sign-In** and **Sign in with Apple**: signing in.
- **Agora**: carrying in-app voice and video calls in real time (not recorded).
- **WhatsApp (Meta)**: sending login codes and, if switched on, job alerts to drivers.
- **Mapbox**: maps on our website.

These providers may process data on servers outside Tunisia (for example in the European Union or the United States), under their own security and privacy terms.`,
    },
    {
      h: '9. Age',
      b: `You must be **at least 18** to use Shnell. Driver documents showing a person under 18 are refused automatically. If you believe a minor has given us data, write to us and we will delete it.`,
    },
    {
      h: '10. Prices, commission and payment',
      b: `- **Prices** are computed by our server from distance, vehicle type, stops and service. On trips open to offers, drivers propose a price and the customer chooses.
- **The customer pays the driver** the agreed price; online card payment is not offered in the apps today.
- **Shnell's commission** is a percentage of the trip price, plus a fixed fee where one applies. It is set per country; the default is **15 %** with no fixed fee. Before sending an offer, the driver sees exactly what they will receive after the commission.
- The commission is taken from the driver's Shnell balance. Drivers top up their balance at our office or by D17 transfer. Below the minimum balance, new jobs are paused until the next top-up.`,
    },
    {
      h: '11. Cancellations',
      b: `**Customers**
- Before a driver accepts, cancelling is free.
- After a driver accepts, the customer must give a reason. The reason decides who carries the cancellation: for example, "the driver asked me to cancel" or "the driver is late" counts partly against the driver.
- Each customer has a reliability score over the last 30 days. When it reaches 100 %, booking is blocked for 24 hours.
- If a driver reports the customer absent, or a load very different from the one declared, and our server confirms the driver was at the pickup (within 500 m), it counts against the customer, not the driver.

**Drivers**
- Cancelling a trip counts as one cancellation. It counts less for a planned trip cancelled more than 24 hours ahead (a quarter) or not confirmed in time (half), and not at all when the customer was confirmed absent.
- For a planned trip, we ask the driver 24 hours before whether they are still going; with no answer 12 hours before the pickup, the trip goes to another driver.`,
    },
    {
      h: '12. Suspensions and account closure',
      b: `**Drivers: the 2ⁿ rule**
- The first **2** cancellations carry no suspension.
- The **3rd** suspends new jobs for **6 hours**, and each further cancellation **doubles** it: 12 h, 24 h, 48 h, and so on (at most one year).
- Every **7 completed trips** erase one cancellation.
- The suspension starts at the last cancellation. During it, the driver receives no jobs and cannot send offers or accept, but keeps access to their history and current trips. Shnell can switch automatic suspensions on or off for all drivers.

**Customers**: see the 24-hour booking block in section 11.

**Closure by Shnell**: we can close an account for fraud, fake or altered documents, arranging trips outside Shnell to avoid the commission, threats or harassment, or repeated abuse. You can contest any decision by writing to shnellservices@gmail.com.`,
    },
    {
      h: '13. Ratings and automatic decisions',
      b: `- **Ratings**: after a trip, the customer and the driver can rate each other. Averages are shown to the other side before a trip; ratings are anonymous.
- **Driver verification**: an AI system (Google Gemini) reads ID cards, driving licences, registration cards and vehicle photos, and can approve or refuse them automatically, for example when a document is blurry, expired, altered, of a person under 18, or does not match the other documents. The reason is shown in the app. Unclear cases go to a member of our team.
- **Automatic rules**: job dispatch (by distance, vehicle, availability and balance), prices, shared-load prices, cancellation scores and suspensions are computed automatically by our server using the rules in this policy.
- **Your right**: you can ask for any of these decisions to be reviewed by a person, and give your point of view, by writing to shnellservices@gmail.com.`,
    },
  ],
};

const FR: PolicyLang = {
  title: 'Politique de confidentialité',
  updated: 'Cette politique a été mise à jour le 8 décembre 2026.',
  sections: [
    {
      h: '1. Qui nous sommes',
      b: `Shnell Logistics (« Shnell », « nous ») exploite l'application Shnell pour les clients, l'application Shnell Driver pour les chauffeurs, Shnell Business pour les entreprises, et le site web. Shnell met en relation les personnes et entreprises qui ont des marchandises à transporter (fret, déménagements, colis, remorquage) avec des chauffeurs indépendants qui possèdent un véhicule.

Cette politique explique quelles données personnelles nous collectons, pourquoi, qui les voit, combien de temps nous les gardons, et vos droits. Elle s'applique aux trois applications et au site web.

**Contact** : Shnell Logistics, Ben Arous, Tunis, Tunisie · shnellservices@gmail.com

Nous respectons la loi tunisienne sur la protection des données personnelles (loi organique n° 2004-63) et, pour les utilisateurs de l'Union européenne, le RGPD. Si nous modifions cette politique sur un point important, nous vous prévenons dans l'application avant que cela s'applique.`,
    },
    {
      h: '2. Données que nous collectons',
      b: `**Tout le monde**
- **Compte** : votre nom, numéro de téléphone, adresse e-mail et photo de profil. Vous vous connectez avec Google ou Apple ; votre numéro est confirmé par un code envoyé sur WhatsApp. Nous n'utilisons pas de mot de passe pour les clients ni pour les chauffeurs.
- **Trajets** : adresses de chargement et de livraison, date et heure, ce que vous envoyez (objets, poids, photos ajoutées, notes), le nom et le téléphone de chaque destinataire, les prix, les offres et l'état du trajet.
- **Messages et appels** : les messages envoyés dans le chat de l'application, et une trace de chaque appel dans l'application (qui a appelé qui, quand, combien de temps, le résultat). **Les appels ne sont pas enregistrés.**
- **Notes et fiabilité** : les notes que vous donnez et recevez, et vos annulations avec leurs motifs.
- **Appareil** : jetons de notification, version de l'application, langue, un identifiant par application installée (pour faire sonner le bon téléphone lors d'un appel), rapports de plantage, et si nos notifications peuvent encore être délivrées (ce qui nous indique que l'application a été désinstallée).

**Clients**
- Votre position lorsque vous choisissez « utiliser ma position » pour un chargement.

**Chauffeurs**
- **Identité** : photos recto verso de votre carte d'identité (ou titre de séjour) et de votre permis de conduire.
- **Véhicule** : photos du véhicule, de sa carte grise et de sa plaque, son type et sa capacité.
- **Position** : votre position GPS précise lorsque vous êtes en ligne ou en course, **y compris quand l'application est en arrière-plan ou l'écran éteint**. Vous en êtes informé et votre accord est demandé avant la demande d'autorisation. Passer hors ligne l'arrête.
- **Revenus** : votre solde, les commissions et les recharges.

**Entreprises (Shnell Business)**
- Nom de l'entreprise, personne de contact, matricule fiscal et registre de commerce, et les chauffeurs de votre flotte.`,
    },
    {
      h: '3. Comment nous utilisons vos données',
      b: `- **Pour réaliser les trajets** : trouver des chauffeurs proches du chargement avec un véhicule adapté, calculer les prix, envoyer les offres, afficher le suivi en direct, organiser les arrêts et clôturer le trajet.
- **Pour vérifier les chauffeurs** : contrôler que les documents sont authentiques, appartiennent à la même personne, ne sont pas expirés, et que le véhicule correspond à ses papiers (voir section 13).
- **Pour garder le service équitable** : compter les annulations, appliquer les règles des sections 11 et 12, et vérifier la position d'un chauffeur qui signale un client absent au chargement.
- **Pour vous contacter** : notifications de trajet, sonneries d'appel, codes de connexion par WhatsApp et messages de service. Si Shnell active cette option, les chauffeurs hors ligne peuvent aussi recevoir un message WhatsApp pour une course proche d'eux.
- **Pour facturer** : calculer la commission Shnell et tenir la comptabilité exigée par la loi.
- **Pour corriger les problèmes et protéger le service** : rapports de plantage, contrôles contre la fraude et les abus, et assistance.

Nous ne **vendons pas** vos données, n'affichons pas de publicité, et n'utilisons aucun traceur publicitaire ou d'analyse dans les applications.`,
    },
    {
      h: '4. Qui voit vos données',
      b: `**Entre les utilisateurs d'un trajet**
- **Le client voit** le nom, la photo, la note et le véhicule du chauffeur et, pendant le trajet seulement, sa position en direct.
- **Le chauffeur voit** le nom et la note du client, les adresses et le détail du chargement, ainsi que le nom et le téléphone du destinataire de chaque arrêt.
- **Numéros de téléphone** : clients et chauffeurs communiquent par le chat et les appels de l'application ; l'application Shnell n'affiche pas le numéro du chauffeur. Pour les trajets réservés par une entreprise via Shnell Business, ou réservés sur notre site web (où aucune application ne peut sonner), le client et le chauffeur voient le numéro l'un de l'autre. Une réservation sur le site exige toujours un numéro confirmé par un code WhatsApp.
- **Chargements partagés** : quand plusieurs clients partagent un camion, chacun ne voit que ses propres points de chargement et de livraison, jamais les adresses des autres.
- **Les entreprises** voient les trajets qu'elles ont réservés et, pour ces trajets, la position en direct de leurs chauffeurs.

**Les documents des chauffeurs** (identité, permis, carte grise) ne sont vus que par l'équipe de vérification de Shnell. Ils ne sont jamais montrés aux clients.

**Les prestataires** qui font fonctionner une partie du service pour nous (section 8), uniquement pour cela.

**Les autorités**, lorsque la loi l'exige, ou pour protéger la sécurité d'une personne ou empêcher une fraude.`,
    },
    {
      h: '5. Sécurité',
      b: `- Tous les échanges entre les applications et nos serveurs sont chiffrés (HTTPS/TLS). Les données sont stockées sur Google Cloud, chiffrées au repos.
- Des règles de base de données décident qui peut lire chaque information : vous ne lisez que vos propres données et les trajets auxquels vous participez. Soldes, notes, résultats de vérification, scores d'annulation et suspensions ne peuvent être écrits que par nos serveurs, jamais par une application.
- Les jetons d'appel sont émis par notre serveur pour chaque appel et expirent.
- Seul le personnel autorisé de Shnell accède à la console d'administration ; les actions sensibles y sont journalisées.

Aucun système n'est parfait. Si une fuite touche vos données, nous vous prévenons, ainsi que l'autorité, comme la loi l'exige.`,
    },
    {
      h: '6. Durée de conservation',
      b: `- **Compte et profil** : tant que votre compte est ouvert.
- **Trajets, prix, commissions et mouvements de solde** : conservés après le trajet pendant la durée exigée par la loi comptable et fiscale (jusqu'à 10 ans), même si vous supprimez votre compte.
- **Messages et traces d'appels** : conservés avec le trajet auquel ils appartiennent. Le chat se ferme à la fin du trajet.
- **Position des chauffeurs** : nous ne gardons que votre **dernière** position, remplacée au fur et à mesure. Nous ne gardons pas l'historique de vos déplacements ; un trajet ne garde que ses points de chargement et de livraison.
- **Documents des chauffeurs** : tant que le compte est ouvert, puis supprimés.
- **Historique des annulations** : conservé pour calculer la fiabilité (sections 11 et 12).

**Supprimer votre compte** : dans l'application, Paramètres › Supprimer le compte, ou par e-mail à shnellservices@gmail.com. Nous supprimons votre compte et vos données personnelles sous 30 jours, sauf ce que la loi nous oblige à garder. Les sauvegardes sont effacées sous 90 jours.`,
    },
    {
      h: '7. Vos droits',
      b: `Vous pouvez nous demander à tout moment :
- d'**accéder** aux données que nous avons sur vous, ou d'en recevoir une copie dans un format courant ;
- de **corriger** des données erronées (vous pouvez aussi modifier votre profil dans l'application) ;
- de **supprimer** vos données (section 6) ;
- de vous **opposer** à une utilisation de vos données, ou de la limiter ;
- qu'**une personne réexamine** une décision automatique vous concernant (section 13).

Écrivez à shnellservices@gmail.com depuis l'e-mail ou le numéro de votre compte. Nous répondons sous 30 jours et pouvons vous demander de confirmer votre identité.

Vous pouvez retirer une autorisation (position, notifications, caméra, micro) à tout moment dans les réglages de votre téléphone ; certaines fonctions s'arrêtent alors.

Si vous pensez que nous utilisons mal vos données, vous pouvez saisir l'INPDP (www.inpdp.tn) ou, dans l'UE, l'autorité de protection des données de votre pays.`,
    },
    {
      h: '8. Prestataires',
      b: `Nous faisons appel à ces prestataires, chacun uniquement pour le service indiqué :
- **Google Firebase** (Google Cloud) : connexion, base de données, stockage des fichiers, fonctions serveur, notifications, rapports de plantage et hébergement du site.
- **Google Maps Platform** : cartes, recherche d'adresses, itinéraires et distances dans les applications.
- **Google Gemini** (IA) : lecture des documents des chauffeurs et des photos de véhicules pour les vérifier (section 13), et aide à notre équipe pour répondre aux questions d'exploitation.
- **Google Sign-In** et **Se connecter avec Apple** : connexion.
- **Agora** : transport des appels audio et vidéo en temps réel (non enregistrés).
- **WhatsApp (Meta)** : envoi des codes de connexion et, si l'option est activée, d'alertes de courses aux chauffeurs.
- **Mapbox** : cartes de notre site web.

Ces prestataires peuvent traiter les données sur des serveurs situés hors de Tunisie (par exemple dans l'Union européenne ou aux États-Unis), selon leurs propres conditions de sécurité et de confidentialité.`,
    },
    {
      h: '9. Âge',
      b: `Vous devez avoir **au moins 18 ans** pour utiliser Shnell. Les documents de chauffeur montrant une personne de moins de 18 ans sont refusés automatiquement. Si vous pensez qu'un mineur nous a transmis des données, écrivez-nous et nous les supprimerons.`,
    },
    {
      h: '10. Prix, commission et paiement',
      b: `- **Les prix** sont calculés par notre serveur selon la distance, le type de véhicule, les arrêts et le service. Pour les trajets ouverts aux offres, les chauffeurs proposent un prix et le client choisit.
- **Le client paie le chauffeur** au prix convenu ; le paiement par carte en ligne n'est pas proposé dans les applications aujourd'hui.
- **La commission Shnell** est un pourcentage du prix du trajet, plus des frais fixes lorsqu'ils s'appliquent. Elle est fixée par pays ; par défaut **15 %** sans frais fixes. Avant d'envoyer une offre, le chauffeur voit exactement ce qu'il recevra après commission.
- La commission est prélevée sur le solde Shnell du chauffeur. Les chauffeurs rechargent leur solde à notre bureau ou par virement D17. Sous le solde minimum, les nouvelles courses sont suspendues jusqu'à la prochaine recharge.`,
    },
    {
      h: '11. Annulations',
      b: `**Clients**
- Avant qu'un chauffeur accepte, l'annulation est gratuite.
- Après acceptation, le client doit donner un motif. Le motif décide qui porte l'annulation : par exemple, « le chauffeur m'a demandé d'annuler » ou « le chauffeur est en retard » compte en partie contre le chauffeur.
- Chaque client a un score de fiabilité sur les 30 derniers jours. À 100 %, la réservation est bloquée pendant 24 heures.
- Si un chauffeur signale un client absent, ou un chargement très différent de celui déclaré, et que notre serveur confirme que le chauffeur était au point de chargement (à moins de 500 m), cela compte contre le client, pas contre le chauffeur.

**Chauffeurs**
- Annuler un trajet compte pour une annulation. Elle compte moins pour un trajet planifié annulé plus de 24 heures à l'avance (un quart) ou non confirmé à temps (la moitié), et pas du tout quand l'absence du client est confirmée.
- Pour un trajet planifié, nous demandons au chauffeur 24 heures avant s'il y va toujours ; sans réponse 12 heures avant le chargement, le trajet passe à un autre chauffeur.`,
    },
    {
      h: '12. Suspensions et fermeture de compte',
      b: `**Chauffeurs : la règle 2ⁿ**
- Les **2** premières annulations n'entraînent pas de suspension.
- La **3e** suspend les nouvelles courses pendant **6 heures**, et chaque annulation suivante **double** la durée : 12 h, 24 h, 48 h, etc. (au plus un an).
- Chaque **7 trajets terminés** effacent une annulation.
- La suspension part de la dernière annulation. Pendant ce temps, le chauffeur ne reçoit pas de courses et ne peut ni faire d'offre ni accepter, mais garde l'accès à son historique et à ses trajets en cours. Shnell peut activer ou désactiver les suspensions automatiques pour tous les chauffeurs.

**Clients** : voir le blocage de 24 heures à la section 11.

**Fermeture par Shnell** : nous pouvons fermer un compte en cas de fraude, de documents faux ou modifiés, de trajets arrangés hors de Shnell pour éviter la commission, de menaces ou de harcèlement, ou d'abus répétés. Vous pouvez contester toute décision en écrivant à shnellservices@gmail.com.`,
    },
    {
      h: '13. Notes et décisions automatiques',
      b: `- **Notes** : après un trajet, le client et le chauffeur peuvent se noter. Les moyennes sont montrées à l'autre partie avant un trajet ; les notes sont anonymes.
- **Vérification des chauffeurs** : un système d'IA (Google Gemini) lit les cartes d'identité, permis, cartes grises et photos de véhicules, et peut les accepter ou les refuser automatiquement, par exemple si un document est flou, expiré, modifié, d'une personne de moins de 18 ans, ou ne correspond pas aux autres documents. Le motif est affiché dans l'application. Les cas incertains sont confiés à un membre de notre équipe.
- **Règles automatiques** : l'attribution des courses (selon la distance, le véhicule, la disponibilité et le solde), les prix, les prix des chargements partagés, les scores d'annulation et les suspensions sont calculés automatiquement par notre serveur selon les règles de cette politique.
- **Votre droit** : vous pouvez demander qu'une personne réexamine l'une de ces décisions, et donner votre point de vue, en écrivant à shnellservices@gmail.com.`,
    },
  ],
};

export const PRIVACY_POLICY: { en: PolicyLang; fr: PolicyLang } = { en: EN, fr: FR };
