import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

const double animatedBottomNavContentHeight = 78;

class NavItem {
  final IconData icon;
  final IconData activeIcon;
  final String label;
  final int badgeCount; // ✅ AJOUTÉ

  const NavItem({
    required this.icon,
    required this.activeIcon,
    required this.label,
    this.badgeCount = 0, // ✅ AJOUTÉ
  });
}

class AnimatedBottomNav extends StatefulWidget {
  final int currentIndex;
  final ValueChanged<int> onTap;
  final List<NavItem> items;
  final Color? backgroundColor;
  final Color? accentColor;

  const AnimatedBottomNav({
    super.key,
    required this.currentIndex,
    required this.onTap,
    required this.items,
    this.backgroundColor,
    this.accentColor,
  });

  @override
  State<AnimatedBottomNav> createState() => _AnimatedBottomNavState();
}

class _AnimatedBottomNavState extends State<AnimatedBottomNav>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 300),
    )..forward();
  }

  @override
  void didUpdateWidget(covariant AnimatedBottomNav oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.currentIndex != widget.currentIndex) {
      _controller.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final safeBottom = MediaQuery.of(context).padding.bottom;
    final totalItems = widget.items.length;
    final accent = widget.accentColor ?? AppColors.orangeDark;
    final bg = widget.backgroundColor ?? Colors.white;

    // ✅ Ajoute l'espace pour la barre système Android
    return Container(
      margin: EdgeInsets.fromLTRB(
        16,
        0,
        16,
        safeBottom > 0 ? safeBottom + 8 : 20,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppRadius.pill),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.12),
            blurRadius: 30,
            offset: const Offset(0, 12),
          ),
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 6),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final itemWidth = constraints.maxWidth / totalItems;

          return Stack(
            alignment: Alignment.centerLeft,
            children: [
              // Pill qui glisse
              AnimatedPositioned(
                duration: const Duration(milliseconds: 320),
                curve: Curves.easeOutCubic,
                left: itemWidth * widget.currentIndex,
                top: 0,
                bottom: 0,
                width: itemWidth,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: Container(
                    decoration: BoxDecoration(
                      color: accent.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(AppRadius.pill),
                    ),
                  ),
                ),
              ),

              // Items
              Row(
                children: List.generate(
                  totalItems,
                  (i) => _NavItemWidget(
                    icon: widget.items[i].icon,
                    activeIcon: widget.items[i].activeIcon,
                    label: widget.items[i].label,
                    badgeCount: widget.items[i].badgeCount, // ✅ AJOUTÉ
                    labelFontSize: totalItems >= 5 ? 10 : 11,
                    selected: widget.currentIndex == i,
                    accent: accent,
                    onTap: () => widget.onTap(i),
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _NavItemWidget extends StatefulWidget {
  final IconData icon;
  final IconData activeIcon;
  final String label;
  final int badgeCount; // ✅ AJOUTÉ
  final double labelFontSize;
  final bool selected;
  final Color accent;
  final VoidCallback onTap;

  const _NavItemWidget({
    required this.icon,
    required this.activeIcon,
    required this.label,
    required this.badgeCount, // ✅ AJOUTÉ
    required this.labelFontSize,
    required this.selected,
    required this.accent,
    required this.onTap,
  });

  @override
  State<_NavItemWidget> createState() => _NavItemWidgetState();
}

class _NavItemWidgetState extends State<_NavItemWidget>
    with SingleTickerProviderStateMixin {
  late final AnimationController _bounceController;

  @override
  void initState() {
    super.initState();
    _bounceController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 450),
    );
  }

  @override
  void didUpdateWidget(covariant _NavItemWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.selected && !oldWidget.selected) {
      _bounceController.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _bounceController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: widget.onTap,
        behavior: HitTestBehavior.opaque,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // ✅ Icône + Badge avec bounce
              AnimatedBuilder(
                animation: _bounceController,
                builder: (context, child) {
                  final t = _bounceController.value;
                  final scale = widget.selected
                      ? 1.0 + (t < 0.5 ? t * 0.3 : (1 - t) * 0.3)
                      : 1.0;
                  return Transform.scale(scale: scale, child: child);
                },
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    // Icône
                    AnimatedSwitcher(
                      duration: const Duration(milliseconds: 200),
                      transitionBuilder: (child, animation) {
                        return ScaleTransition(
                          scale: animation,
                          child: FadeTransition(
                            opacity: animation,
                            child: child,
                          ),
                        );
                      },
                      child: Icon(
                        widget.selected ? widget.activeIcon : widget.icon,
                        key: ValueKey(widget.selected),
                        color: widget.selected
                            ? widget.accent
                            : AppColors.textTertiary,
                        size: 24,
                      ),
                    ),

                    // ✅ Badge rouge
                    if (widget.badgeCount > 0)
                      Positioned(
                        right: -8,
                        top: -6,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 5,
                            vertical: 2,
                          ),
                          constraints: const BoxConstraints(minWidth: 18),
                          decoration: BoxDecoration(
                            color: AppColors.danger,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: Colors.white, width: 1.5),
                          ),
                          child: Text(
                            widget.badgeCount > 99
                                ? '99+'
                                : '${widget.badgeCount}',
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 9,
                              fontWeight: FontWeight.w900,
                              height: 1.2,
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 4),

              // Label
              AnimatedDefaultTextStyle(
                duration: const Duration(milliseconds: 220),
                style: TextStyle(
                  fontSize: widget.labelFontSize,
                  fontWeight: widget.selected
                      ? FontWeight.w800
                      : FontWeight.w600,
                  color: widget.selected
                      ? widget.accent
                      : AppColors.textTertiary,
                ),
                child: Text(widget.label),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
