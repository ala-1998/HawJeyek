import 'package:flutter/material.dart';

class HawJeyekLogo extends StatelessWidget {
  final double size;
  final bool withShadow;

  const HawJeyekLogo({
    super.key,
    this.size = 100,
    this.withShadow = false,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: Image.asset(
        'assets/images/logo.png',
        fit: BoxFit.contain,
        errorBuilder: (_, __, ___) => _fallback(size),
      ),
    );
  }

  Widget _fallback(double size) {
    return Container(
      width: size,
      height: size,
      decoration: const BoxDecoration(
        color: Color(0xFFFFC107),
        shape: BoxShape.circle,
      ),
      child: Icon(
        Icons.delivery_dining_rounded,
        color: Colors.black,
        size: size * 0.5,
      ),
    );
  }
}

class HawJeyekWordmark extends StatelessWidget {
  final double fontSize;

  const HawJeyekWordmark({super.key, this.fontSize = 28});

  @override
  Widget build(BuildContext context) {
    return Text(
      'HawJeyek',
      style: TextStyle(
        fontSize: fontSize,
        fontWeight: FontWeight.w900,
        letterSpacing: -0.8,
        color: const Color(0xFFFF6B00),
        height: 1.1,
      ),
    );
  }
}

class HawJeyekLogoSmall extends StatelessWidget {
  final double size;

  const HawJeyekLogoSmall({super.key, this.size = 32});

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/images/logo.png',
      width: size,
      height: size,
      fit: BoxFit.contain,
      errorBuilder: (_, __, ___) => Container(
        width: size,
        height: size,
        decoration: const BoxDecoration(
          color: Color(0xFFFFC107),
          shape: BoxShape.circle,
        ),
        child: const Icon(
          Icons.delivery_dining_rounded,
          color: Colors.black,
          size: 20,
        ),
      ),
    );
  }
}