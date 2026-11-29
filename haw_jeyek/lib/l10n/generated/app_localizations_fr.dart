// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for French (`fr`).
class AppLocalizationsFr extends AppLocalizations {
  AppLocalizationsFr([String locale = 'fr']) : super(locale);

  @override
  String get fastDeliveryReliable => 'Livraison rapide et fiable';

  @override
  String get loginTitle => 'Connexion';

  @override
  String get loginSubtitle => 'Accédez à votre compte HawJeyek';

  @override
  String get email => 'Email';

  @override
  String get emailHint => 'vous@exemple.com';

  @override
  String get password => 'Mot de passe';

  @override
  String get forgotPassword => 'Mot de passe oublié ?';

  @override
  String get signIn => 'Se connecter';

  @override
  String get signingIn => 'Connexion...';

  @override
  String get newHere => 'NOUVEAU ?';

  @override
  String get createAccount => 'Créer un compte';

  @override
  String get loginFailed => 'Échec de la connexion';

  @override
  String get validationEmailRequired => 'Veuillez saisir votre email';

  @override
  String get validationEmailInvalid => 'Format d\'email invalide';

  @override
  String get validationPasswordRequired => 'Veuillez saisir votre mot de passe';

  @override
  String get validationPasswordMin => 'Au moins 6 caractères requis';

  @override
  String get registerTitle => 'Créer un compte';

  @override
  String get registerSubtitle => 'Rejoignez la communauté HawJeyek';

  @override
  String get registerAs => 'Je m\'inscris en tant que';

  @override
  String get clientRole => 'Client';

  @override
  String get courierRole => 'Livreur';

  @override
  String get merchantRole => 'Commerçant';

  @override
  String get validationNameRequired => 'Veuillez saisir votre nom complet';

  @override
  String get validationNameMin => 'Le nom doit contenir au moins 3 caractères';

  @override
  String get validationPhoneRequired => 'Veuillez saisir votre numéro';

  @override
  String get validationPhoneInvalid => 'Numéro de téléphone invalide';

  @override
  String get validationConfirmPassword =>
      'Veuillez confirmer votre mot de passe';

  @override
  String get validationPasswordsMismatch =>
      'Les mots de passe ne correspondent pas';

  @override
  String get registerFailed => 'Échec de l\'inscription';

  @override
  String get fullName => 'Nom complet';

  @override
  String get phone => 'Téléphone';

  @override
  String get phoneHint => '+216 XX XXX XXX';

  @override
  String get confirmPassword => 'Confirmer le mot de passe';

  @override
  String get creatingAccount => 'Création...';

  @override
  String get createMyAccount => 'Créer mon compte';

  @override
  String get alreadyAccount => 'J\'ai déjà un compte';

  @override
  String get navRestaurants => 'Restos';

  @override
  String get navShops => 'Boutiques';

  @override
  String get navOrders => 'Commandes';

  @override
  String get navOnDemand => 'À la demande';

  @override
  String get navProfile => 'Profil';

  @override
  String get viewCart => 'Voir mon panier';

  @override
  String get validateOrder => 'Valider la commande';

  @override
  String get deliveryTo => 'Livrer à';

  @override
  String get myLocation => 'Ma position';

  @override
  String get searchPlaceholder => 'Rechercher un plat, un resto...';

  @override
  String get categoryAll => 'Tout';

  @override
  String get categoryPizza => 'Pizza';

  @override
  String get categorySushi => 'Sushi';

  @override
  String get categoryFastFood => 'Fast-food';

  @override
  String get categoryDessert => 'Dessert';

  @override
  String get categoryDrinks => 'Boissons';

  @override
  String get noRestaurantsFound => 'Aucun restaurant trouvé.';

  @override
  String get popularRestaurants => 'Restaurants populaires';

  @override
  String restaurantResultCount(int count) {
    return '$count résultats';
  }

  @override
  String get promo => 'PROMO';

  @override
  String get closed => 'FERMÉ';

  @override
  String get open => 'OUVERT';

  @override
  String get retry => 'Réessayer';

  @override
  String get sessionExpired => 'Session expirée';

  @override
  String get reloginForProfile =>
      'Veuillez vous reconnecter pour accéder à votre profil.';

  @override
  String get personalInfo => 'Informations personnelles';

  @override
  String get myActivities => 'Mes activités';

  @override
  String get myOrders => 'Mes commandes';

  @override
  String get settings => 'Paramètres';

  @override
  String get notifications => 'Notifications';

  @override
  String get notificationsEnabled => 'Notifications activées';

  @override
  String get notificationsDisabled => 'Notifications désactivées';

  @override
  String get language => 'Langue';

  @override
  String get support => 'Support';

  @override
  String get helpCenter => 'Centre d\'aide';

  @override
  String get logout => 'Se déconnecter';

  @override
  String get chooseLanguage => 'Choisir la langue';

  @override
  String get french => 'Français';

  @override
  String get arabic => 'العربية';

  @override
  String get english => 'English';

  @override
  String get logoutQuestion => 'Se déconnecter ?';

  @override
  String get logoutConfirmation =>
      'Vous serez redirigé vers l\'écran de connexion.';

  @override
  String get cancel => 'Annuler';

  @override
  String get yes => 'Oui';

  @override
  String get languageSaveError => 'La langue n\'a pas pu être enregistrée.';

  @override
  String get promoCodeTitle => 'Code promo';

  @override
  String get promoCodeHint => 'Saisir un code promo';

  @override
  String get applyPromo => 'Appliquer';

  @override
  String get promoApplied => 'Code promo appliqué.';

  @override
  String get promoDiscount => 'Remise';
}
