import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:haw_jeyek/core/providers/locale_provider.dart';
import 'package:haw_jeyek/l10n/generated/app_localizations.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('saves and restores the selected language', () async {
    final provider = LocaleProvider();
    await provider.loadSavedLocale();
    expect(provider.locale.languageCode, 'fr');

    await provider.setLanguage('ar');
    expect(provider.locale.languageCode, 'ar');

    final restoredProvider = LocaleProvider();
    await restoredProvider.loadSavedLocale();
    expect(restoredProvider.locale.languageCode, 'ar');

    provider.dispose();
    restoredProvider.dispose();
  });

  test('rejects unsupported language codes', () async {
    final provider = LocaleProvider();

    await expectLater(provider.setLanguage('de'), throwsArgumentError);
    expect(provider.locale.languageCode, 'fr');

    provider.dispose();
  });

  testWidgets('Arabic localization applies right-to-left direction', (
    tester,
  ) async {
    final provider = LocaleProvider();
    await provider.setLanguage('ar');

    await tester.pumpWidget(
      ChangeNotifierProvider<LocaleProvider>.value(
        value: provider,
        child: Consumer<LocaleProvider>(
          builder: (context, localeProvider, _) => MaterialApp(
            locale: localeProvider.locale,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            home: Builder(
              builder: (context) => Text(
                AppLocalizations.of(context)!.loginTitle,
                textDirection: Directionality.of(context),
              ),
            ),
          ),
        ),
      ),
    );

    expect(find.text('تسجيل الدخول'), findsOneWidget);
    expect(
      tester.widget<Text>(find.text('تسجيل الدخول')).textDirection,
      TextDirection.rtl,
    );

    provider.dispose();
  });
}
