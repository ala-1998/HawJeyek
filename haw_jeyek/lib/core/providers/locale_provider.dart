import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class LocaleProvider extends ChangeNotifier {
  static const supportedLanguageCodes = {'fr', 'en', 'ar'};

  Locale _locale = const Locale('fr');

  Locale get locale => _locale;

  Future<void> loadSavedLocale() async {
    final preferences = await SharedPreferences.getInstance();
    final languageCode = preferences.getString('locale');
    if (languageCode == null ||
        !supportedLanguageCodes.contains(languageCode)) {
      return;
    }

    _locale = Locale(languageCode);
  }

  Future<void> setLanguage(String languageCode) async {
    if (!supportedLanguageCodes.contains(languageCode)) {
      throw ArgumentError.value(languageCode, 'languageCode');
    }
    if (_locale.languageCode == languageCode) return;

    final preferences = await SharedPreferences.getInstance();
    final saved = await preferences.setString('locale', languageCode);
    if (!saved) {
      throw StateError('The selected language could not be saved.');
    }

    _locale = Locale(languageCode);
    notifyListeners();
  }
}
