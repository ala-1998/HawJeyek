// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get fastDeliveryReliable => 'Fast and reliable delivery';

  @override
  String get loginTitle => 'Sign in';

  @override
  String get loginSubtitle => 'Access your HawJeyek account';

  @override
  String get email => 'Email';

  @override
  String get emailHint => 'you@example.com';

  @override
  String get password => 'Password';

  @override
  String get forgotPassword => 'Forgot password?';

  @override
  String get signIn => 'Sign in';

  @override
  String get signingIn => 'Signing in...';

  @override
  String get newHere => 'NEW HERE?';

  @override
  String get createAccount => 'Create an account';

  @override
  String get loginFailed => 'Sign-in failed';

  @override
  String get validationEmailRequired => 'Please enter your email';

  @override
  String get validationEmailInvalid => 'Invalid email format';

  @override
  String get validationPasswordRequired => 'Please enter your password';

  @override
  String get validationPasswordMin => 'At least 6 characters are required';

  @override
  String get registerTitle => 'Create an account';

  @override
  String get registerSubtitle => 'Join the HawJeyek community';

  @override
  String get registerAs => 'I want to sign up as';

  @override
  String get clientRole => 'Customer';

  @override
  String get courierRole => 'Courier';

  @override
  String get merchantRole => 'Merchant';

  @override
  String get validationNameRequired => 'Please enter your full name';

  @override
  String get validationNameMin =>
      'Your name must contain at least 3 characters';

  @override
  String get validationPhoneRequired => 'Please enter your phone number';

  @override
  String get validationPhoneInvalid => 'Invalid phone number';

  @override
  String get validationConfirmPassword => 'Please confirm your password';

  @override
  String get validationPasswordsMismatch => 'Passwords do not match';

  @override
  String get registerFailed => 'Sign-up failed';

  @override
  String get fullName => 'Full name';

  @override
  String get phone => 'Phone';

  @override
  String get phoneHint => '+216 XX XXX XXX';

  @override
  String get confirmPassword => 'Confirm password';

  @override
  String get creatingAccount => 'Creating account...';

  @override
  String get createMyAccount => 'Create my account';

  @override
  String get alreadyAccount => 'I already have an account';

  @override
  String get navRestaurants => 'Restaurants';

  @override
  String get navShops => 'Shops';

  @override
  String get navOrders => 'Orders';

  @override
  String get navOnDemand => 'On-Demand';

  @override
  String get navProfile => 'Profile';

  @override
  String get viewCart => 'View my cart';

  @override
  String get validateOrder => 'Place your order';

  @override
  String get deliveryTo => 'Deliver to';

  @override
  String get myLocation => 'My location';

  @override
  String get searchPlaceholder => 'Search for a dish or restaurant...';

  @override
  String get categoryAll => 'All';

  @override
  String get categoryPizza => 'Pizza';

  @override
  String get categorySushi => 'Sushi';

  @override
  String get categoryFastFood => 'Fast food';

  @override
  String get categoryDessert => 'Dessert';

  @override
  String get categoryDrinks => 'Drinks';

  @override
  String get noRestaurantsFound => 'No restaurants found.';

  @override
  String get popularRestaurants => 'Popular restaurants';

  @override
  String restaurantResultCount(int count) {
    return '$count results';
  }

  @override
  String get promo => 'DEAL';

  @override
  String get closed => 'CLOSED';

  @override
  String get open => 'OPEN';

  @override
  String get retry => 'Retry';

  @override
  String get sessionExpired => 'Session expired';

  @override
  String get reloginForProfile =>
      'Please sign in again to access your profile.';

  @override
  String get personalInfo => 'Personal information';

  @override
  String get myActivities => 'My activity';

  @override
  String get myOrders => 'My orders';

  @override
  String get settings => 'Settings';

  @override
  String get notifications => 'Notifications';

  @override
  String get notificationsEnabled => 'Notifications enabled';

  @override
  String get notificationsDisabled => 'Notifications disabled';

  @override
  String get language => 'Language';

  @override
  String get support => 'Support';

  @override
  String get helpCenter => 'Help center';

  @override
  String get logout => 'Sign out';

  @override
  String get chooseLanguage => 'Choose a language';

  @override
  String get french => 'Français';

  @override
  String get arabic => 'العربية';

  @override
  String get english => 'English';

  @override
  String get logoutQuestion => 'Sign out?';

  @override
  String get logoutConfirmation =>
      'You will be redirected to the sign-in screen.';

  @override
  String get cancel => 'Cancel';

  @override
  String get yes => 'Yes';

  @override
  String get languageSaveError => 'The language preference could not be saved.';

  @override
  String get promoCodeTitle => 'Promo code';

  @override
  String get promoCodeHint => 'Enter a promo code';

  @override
  String get applyPromo => 'Apply';

  @override
  String get promoApplied => 'Promo code applied.';

  @override
  String get promoDiscount => 'Discount';
}
