import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_ar.dart';
import 'app_localizations_en.dart';
import 'app_localizations_fr.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'generated/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations? of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations);
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('fr'),
    Locale('en'),
    Locale('ar'),
  ];

  /// No description provided for @fastDeliveryReliable.
  ///
  /// In fr, this message translates to:
  /// **'Livraison rapide et fiable'**
  String get fastDeliveryReliable;

  /// No description provided for @loginTitle.
  ///
  /// In fr, this message translates to:
  /// **'Connexion'**
  String get loginTitle;

  /// No description provided for @loginSubtitle.
  ///
  /// In fr, this message translates to:
  /// **'Accédez à votre compte HawJeyek'**
  String get loginSubtitle;

  /// No description provided for @email.
  ///
  /// In fr, this message translates to:
  /// **'Email'**
  String get email;

  /// No description provided for @emailHint.
  ///
  /// In fr, this message translates to:
  /// **'vous@exemple.com'**
  String get emailHint;

  /// No description provided for @password.
  ///
  /// In fr, this message translates to:
  /// **'Mot de passe'**
  String get password;

  /// No description provided for @forgotPassword.
  ///
  /// In fr, this message translates to:
  /// **'Mot de passe oublié ?'**
  String get forgotPassword;

  /// No description provided for @signIn.
  ///
  /// In fr, this message translates to:
  /// **'Se connecter'**
  String get signIn;

  /// No description provided for @signingIn.
  ///
  /// In fr, this message translates to:
  /// **'Connexion...'**
  String get signingIn;

  /// No description provided for @newHere.
  ///
  /// In fr, this message translates to:
  /// **'NOUVEAU ?'**
  String get newHere;

  /// No description provided for @createAccount.
  ///
  /// In fr, this message translates to:
  /// **'Créer un compte'**
  String get createAccount;

  /// No description provided for @loginFailed.
  ///
  /// In fr, this message translates to:
  /// **'Échec de la connexion'**
  String get loginFailed;

  /// No description provided for @validationEmailRequired.
  ///
  /// In fr, this message translates to:
  /// **'Veuillez saisir votre email'**
  String get validationEmailRequired;

  /// No description provided for @validationEmailInvalid.
  ///
  /// In fr, this message translates to:
  /// **'Format d\'email invalide'**
  String get validationEmailInvalid;

  /// No description provided for @validationPasswordRequired.
  ///
  /// In fr, this message translates to:
  /// **'Veuillez saisir votre mot de passe'**
  String get validationPasswordRequired;

  /// No description provided for @validationPasswordMin.
  ///
  /// In fr, this message translates to:
  /// **'Au moins 6 caractères requis'**
  String get validationPasswordMin;

  /// No description provided for @registerTitle.
  ///
  /// In fr, this message translates to:
  /// **'Créer un compte'**
  String get registerTitle;

  /// No description provided for @registerSubtitle.
  ///
  /// In fr, this message translates to:
  /// **'Rejoignez la communauté HawJeyek'**
  String get registerSubtitle;

  /// No description provided for @registerAs.
  ///
  /// In fr, this message translates to:
  /// **'Je m\'inscris en tant que'**
  String get registerAs;

  /// No description provided for @clientRole.
  ///
  /// In fr, this message translates to:
  /// **'Client'**
  String get clientRole;

  /// No description provided for @courierRole.
  ///
  /// In fr, this message translates to:
  /// **'Livreur'**
  String get courierRole;

  /// No description provided for @merchantRole.
  ///
  /// In fr, this message translates to:
  /// **'Commerçant'**
  String get merchantRole;

  /// No description provided for @validationNameRequired.
  ///
  /// In fr, this message translates to:
  /// **'Veuillez saisir votre nom complet'**
  String get validationNameRequired;

  /// No description provided for @validationNameMin.
  ///
  /// In fr, this message translates to:
  /// **'Le nom doit contenir au moins 3 caractères'**
  String get validationNameMin;

  /// No description provided for @validationPhoneRequired.
  ///
  /// In fr, this message translates to:
  /// **'Veuillez saisir votre numéro'**
  String get validationPhoneRequired;

  /// No description provided for @validationPhoneInvalid.
  ///
  /// In fr, this message translates to:
  /// **'Numéro de téléphone invalide'**
  String get validationPhoneInvalid;

  /// No description provided for @validationConfirmPassword.
  ///
  /// In fr, this message translates to:
  /// **'Veuillez confirmer votre mot de passe'**
  String get validationConfirmPassword;

  /// No description provided for @validationPasswordsMismatch.
  ///
  /// In fr, this message translates to:
  /// **'Les mots de passe ne correspondent pas'**
  String get validationPasswordsMismatch;

  /// No description provided for @registerFailed.
  ///
  /// In fr, this message translates to:
  /// **'Échec de l\'inscription'**
  String get registerFailed;

  /// No description provided for @fullName.
  ///
  /// In fr, this message translates to:
  /// **'Nom complet'**
  String get fullName;

  /// No description provided for @phone.
  ///
  /// In fr, this message translates to:
  /// **'Téléphone'**
  String get phone;

  /// No description provided for @phoneHint.
  ///
  /// In fr, this message translates to:
  /// **'+216 XX XXX XXX'**
  String get phoneHint;

  /// No description provided for @confirmPassword.
  ///
  /// In fr, this message translates to:
  /// **'Confirmer le mot de passe'**
  String get confirmPassword;

  /// No description provided for @creatingAccount.
  ///
  /// In fr, this message translates to:
  /// **'Création...'**
  String get creatingAccount;

  /// No description provided for @createMyAccount.
  ///
  /// In fr, this message translates to:
  /// **'Créer mon compte'**
  String get createMyAccount;

  /// No description provided for @alreadyAccount.
  ///
  /// In fr, this message translates to:
  /// **'J\'ai déjà un compte'**
  String get alreadyAccount;

  /// No description provided for @navRestaurants.
  ///
  /// In fr, this message translates to:
  /// **'Restos'**
  String get navRestaurants;

  /// No description provided for @navShops.
  ///
  /// In fr, this message translates to:
  /// **'Boutiques'**
  String get navShops;

  /// No description provided for @navOrders.
  ///
  /// In fr, this message translates to:
  /// **'Commandes'**
  String get navOrders;

  /// No description provided for @navOnDemand.
  ///
  /// In fr, this message translates to:
  /// **'À la demande'**
  String get navOnDemand;

  /// No description provided for @navProfile.
  ///
  /// In fr, this message translates to:
  /// **'Profil'**
  String get navProfile;

  /// No description provided for @viewCart.
  ///
  /// In fr, this message translates to:
  /// **'Voir mon panier'**
  String get viewCart;

  /// No description provided for @validateOrder.
  ///
  /// In fr, this message translates to:
  /// **'Valider la commande'**
  String get validateOrder;

  /// No description provided for @deliveryTo.
  ///
  /// In fr, this message translates to:
  /// **'Livrer à'**
  String get deliveryTo;

  /// No description provided for @myLocation.
  ///
  /// In fr, this message translates to:
  /// **'Ma position'**
  String get myLocation;

  /// No description provided for @searchPlaceholder.
  ///
  /// In fr, this message translates to:
  /// **'Rechercher un plat, un resto...'**
  String get searchPlaceholder;

  /// No description provided for @categoryAll.
  ///
  /// In fr, this message translates to:
  /// **'Tout'**
  String get categoryAll;

  /// No description provided for @categoryPizza.
  ///
  /// In fr, this message translates to:
  /// **'Pizza'**
  String get categoryPizza;

  /// No description provided for @categorySushi.
  ///
  /// In fr, this message translates to:
  /// **'Sushi'**
  String get categorySushi;

  /// No description provided for @categoryFastFood.
  ///
  /// In fr, this message translates to:
  /// **'Fast-food'**
  String get categoryFastFood;

  /// No description provided for @categoryDessert.
  ///
  /// In fr, this message translates to:
  /// **'Dessert'**
  String get categoryDessert;

  /// No description provided for @categoryDrinks.
  ///
  /// In fr, this message translates to:
  /// **'Boissons'**
  String get categoryDrinks;

  /// No description provided for @noRestaurantsFound.
  ///
  /// In fr, this message translates to:
  /// **'Aucun restaurant trouvé.'**
  String get noRestaurantsFound;

  /// No description provided for @popularRestaurants.
  ///
  /// In fr, this message translates to:
  /// **'Restaurants populaires'**
  String get popularRestaurants;

  /// No description provided for @restaurantResultCount.
  ///
  /// In fr, this message translates to:
  /// **'{count} résultats'**
  String restaurantResultCount(int count);

  /// No description provided for @promo.
  ///
  /// In fr, this message translates to:
  /// **'PROMO'**
  String get promo;

  /// No description provided for @closed.
  ///
  /// In fr, this message translates to:
  /// **'FERMÉ'**
  String get closed;

  /// No description provided for @open.
  ///
  /// In fr, this message translates to:
  /// **'OUVERT'**
  String get open;

  /// No description provided for @retry.
  ///
  /// In fr, this message translates to:
  /// **'Réessayer'**
  String get retry;

  /// No description provided for @sessionExpired.
  ///
  /// In fr, this message translates to:
  /// **'Session expirée'**
  String get sessionExpired;

  /// No description provided for @reloginForProfile.
  ///
  /// In fr, this message translates to:
  /// **'Veuillez vous reconnecter pour accéder à votre profil.'**
  String get reloginForProfile;

  /// No description provided for @personalInfo.
  ///
  /// In fr, this message translates to:
  /// **'Informations personnelles'**
  String get personalInfo;

  /// No description provided for @myActivities.
  ///
  /// In fr, this message translates to:
  /// **'Mes activités'**
  String get myActivities;

  /// No description provided for @myOrders.
  ///
  /// In fr, this message translates to:
  /// **'Mes commandes'**
  String get myOrders;

  /// No description provided for @settings.
  ///
  /// In fr, this message translates to:
  /// **'Paramètres'**
  String get settings;

  /// No description provided for @notifications.
  ///
  /// In fr, this message translates to:
  /// **'Notifications'**
  String get notifications;

  /// No description provided for @notificationsEnabled.
  ///
  /// In fr, this message translates to:
  /// **'Notifications activées'**
  String get notificationsEnabled;

  /// No description provided for @notificationsDisabled.
  ///
  /// In fr, this message translates to:
  /// **'Notifications désactivées'**
  String get notificationsDisabled;

  /// No description provided for @language.
  ///
  /// In fr, this message translates to:
  /// **'Langue'**
  String get language;

  /// No description provided for @support.
  ///
  /// In fr, this message translates to:
  /// **'Support'**
  String get support;

  /// No description provided for @helpCenter.
  ///
  /// In fr, this message translates to:
  /// **'Centre d\'aide'**
  String get helpCenter;

  /// No description provided for @logout.
  ///
  /// In fr, this message translates to:
  /// **'Se déconnecter'**
  String get logout;

  /// No description provided for @chooseLanguage.
  ///
  /// In fr, this message translates to:
  /// **'Choisir la langue'**
  String get chooseLanguage;

  /// No description provided for @french.
  ///
  /// In fr, this message translates to:
  /// **'Français'**
  String get french;

  /// No description provided for @arabic.
  ///
  /// In fr, this message translates to:
  /// **'العربية'**
  String get arabic;

  /// No description provided for @english.
  ///
  /// In fr, this message translates to:
  /// **'English'**
  String get english;

  /// No description provided for @logoutQuestion.
  ///
  /// In fr, this message translates to:
  /// **'Se déconnecter ?'**
  String get logoutQuestion;

  /// No description provided for @logoutConfirmation.
  ///
  /// In fr, this message translates to:
  /// **'Vous serez redirigé vers l\'écran de connexion.'**
  String get logoutConfirmation;

  /// No description provided for @cancel.
  ///
  /// In fr, this message translates to:
  /// **'Annuler'**
  String get cancel;

  /// No description provided for @yes.
  ///
  /// In fr, this message translates to:
  /// **'Oui'**
  String get yes;

  /// No description provided for @languageSaveError.
  ///
  /// In fr, this message translates to:
  /// **'La langue n\'a pas pu être enregistrée.'**
  String get languageSaveError;

  /// No description provided for @promoCodeTitle.
  ///
  /// In fr, this message translates to:
  /// **'Code promo'**
  String get promoCodeTitle;

  /// No description provided for @promoCodeHint.
  ///
  /// In fr, this message translates to:
  /// **'Saisir un code promo'**
  String get promoCodeHint;

  /// No description provided for @applyPromo.
  ///
  /// In fr, this message translates to:
  /// **'Appliquer'**
  String get applyPromo;

  /// No description provided for @promoApplied.
  ///
  /// In fr, this message translates to:
  /// **'Code promo appliqué.'**
  String get promoApplied;

  /// No description provided for @promoDiscount.
  ///
  /// In fr, this message translates to:
  /// **'Remise'**
  String get promoDiscount;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['ar', 'en', 'fr'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'ar':
      return AppLocalizationsAr();
    case 'en':
      return AppLocalizationsEn();
    case 'fr':
      return AppLocalizationsFr();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
