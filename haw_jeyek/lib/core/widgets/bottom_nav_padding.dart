import 'package:flutter/material.dart';

import 'animated_bottom_nav.dart';

class BottomNavAwarePadding extends StatelessWidget {
  final Widget child;
  final double extraBottomPadding;

  const BottomNavAwarePadding({
    super.key,
    required this.child,
    this.extraBottomPadding = 0,
  });

  @override
  Widget build(BuildContext context) {
    final safeBottom = MediaQuery.viewPaddingOf(context).bottom;
    final navBottomMargin = safeBottom > 0 ? safeBottom + 8 : 20.0;

    return Padding(
      padding: EdgeInsets.only(
        bottom:
            animatedBottomNavContentHeight +
            navBottomMargin +
            extraBottomPadding,
      ),
      child: child,
    );
  }
}
