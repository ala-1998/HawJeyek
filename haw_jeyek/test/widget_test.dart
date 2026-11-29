import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:haw_jeyek/l10n/generated/app_localizations.dart';

void main() {
  testWidgets('promo code labels are localized', (tester) async {
    await tester.pumpWidget(_localizedApp(const Locale('fr')));
    expect(find.text('Code promo'), findsOneWidget);

    await tester.pumpWidget(_localizedApp(const Locale('en')));
    expect(find.text('Promo code'), findsOneWidget);

    await tester.pumpWidget(_localizedApp(const Locale('ar')));
    expect(find.text('الرمز الترويجي'), findsOneWidget);
  });
}

Widget _localizedApp(Locale locale) {
  return MaterialApp(
    locale: locale,
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    home: Builder(
      builder: (context) => Text(AppLocalizations.of(context)!.promoCodeTitle),
    ),
  );
}
