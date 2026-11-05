import 'package:flutter/material.dart';

class RatingStars extends StatelessWidget {
  final int rating;
  final int max;
  final double size;
  final ValueChanged<int>? onChanged;
  final Color activeColor;
  final Color inactiveColor;

  const RatingStars({
    super.key,
    required this.rating,
    this.max = 5,
    this.size = 32,
    this.onChanged,
    this.activeColor = const Color(0xFFFFB300),
    this.inactiveColor = const Color(0xFFE0E0E0),
  });

  @override
  Widget build(BuildContext context) {
    final isInteractive = onChanged != null;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: List.generate(max, (index) {
        final starValue = index + 1;
        final filled = starValue <= rating;

        final star = AnimatedScale(
          duration: const Duration(milliseconds: 150),
          scale: filled ? 1.0 : 0.95,
          child: Icon(
            filled ? Icons.star_rounded : Icons.star_outline_rounded,
            color: filled ? activeColor : inactiveColor,
            size: size,
          ),
        );

        if (!isInteractive) return star;

        return GestureDetector(
          onTap: () => onChanged!(starValue),
          behavior: HitTestBehavior.opaque,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 2),
            child: star,
          ),
        );
      }),
    );
  }
}