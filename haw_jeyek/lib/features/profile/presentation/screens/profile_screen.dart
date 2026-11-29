import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/providers/locale_provider.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../../../auth/presentation/providers/auth_provider.dart';
import '../../../order_cart/presentation/providers/cart_provider.dart';
import '../../../order_cart/presentation/screens/client_orders_screen.dart';
import 'help_center_screen.dart';

class ProfileScreen extends StatefulWidget {
  static const String routeName = '/profile';

  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  bool _notificationsEnabled = true;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    );
    _controller.forward();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Animation<double> _getAnimation(double start, double end) {
    return CurvedAnimation(
      parent: _controller,
      curve: Interval(start, end, curve: Curves.easeOutCubic),
    );
  }

  @override
  Widget build(BuildContext context) {
    // 🎯 Nesta3mlou Consumer bch nchoufou 7alet AuthProvider mrigla
    return Consumer<AuthProvider>(
      builder: (context, auth, child) {
        final user = auth.user;
        final l10n = AppLocalizations.of(context)!;
        final localeProvider = context.watch<LocaleProvider>();

        // 🎯 7alet el mochkla: Ken el user null (session tay7a), ma nkhaliwch el app te3mel load 3al 7it
        if (user == null) {
          return Scaffold(
            backgroundColor: AppColors.bg,
            body: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(20),
                      decoration: BoxDecoration(
                        color: AppColors.danger.withValues(alpha: 0.1),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.person_off_rounded,
                        size: 60,
                        color: AppColors.danger,
                      ),
                    ),
                    const SizedBox(height: 24),
                    Text(
                      l10n.sessionExpired,
                      style: TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      l10n.reloginForProfile,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 32),
                    SizedBox(
                      width: double.infinity,
                      height: 54,
                      child: FilledButton(
                        style: FilledButton.styleFrom(
                          backgroundColor: AppColors.black,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(AppRadius.md),
                          ),
                        ),
                        onPressed: () {
                          Navigator.of(
                            context,
                          ).pushNamedAndRemoveUntil('/login', (route) => false);
                        },
                        child: Text(
                          l10n.signIn,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        }

        // 🎯 Iza el user mawjoud, nzidou el Design w el Animations
        return Scaffold(
          backgroundColor: AppColors.bg,
          body: RefreshIndicator(
            onRefresh: () async {
              // Ken t7eb ta3mel refresh lel user data houni
              await Future.delayed(const Duration(seconds: 1));
            },
            color: AppColors.orangeDark,
            child: SingleChildScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              child: Column(
                children: [
                  // ==========================================
                  // 🎯 HEADER (Animé : Slide down + Fade)
                  // ==========================================
                  _AnimatedEntrance(
                    animation: _getAnimation(0.0, 0.4),
                    offsetY: -30,
                    child: Container(
                      padding: const EdgeInsets.only(
                        top: 70,
                        bottom: 30,
                        left: 20,
                        right: 20,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: const BorderRadius.vertical(
                          bottom: Radius.circular(40),
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.03),
                            blurRadius: 20,
                            offset: const Offset(0, 10),
                          ),
                        ],
                      ),
                      child: Column(
                        children: [
                          // 🎯 Avatar (Animé : Scale in)
                          ScaleTransition(
                            scale: _getAnimation(0.1, 0.5),
                            child: Container(
                              width: 100,
                              height: 100,
                              decoration: BoxDecoration(
                                gradient: AppColors.brandGradient,
                                shape: BoxShape.circle,
                                boxShadow: AppShadow.yellowGlow,
                              ),
                              padding: const EdgeInsets.all(4),
                              child: Container(
                                decoration: const BoxDecoration(
                                  color: Colors.white,
                                  shape: BoxShape.circle,
                                ),
                                alignment: Alignment.center,
                                child: Text(
                                  user.name.isNotEmpty
                                      ? user.name[0].toUpperCase()
                                      : '?',
                                  style: const TextStyle(
                                    fontSize: 40,
                                    fontWeight: FontWeight.w900,
                                    color: AppColors.orangeDark,
                                  ),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                          Text(
                            user.name,
                            style: const TextStyle(
                              fontSize: 24,
                              fontWeight: FontWeight.w900,
                              letterSpacing: -0.5,
                              color: AppColors.black,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            user.email,
                            style: const TextStyle(
                              fontSize: 14,
                              color: AppColors.textSecondary,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(height: 16),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 16,
                              vertical: 8,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.black,
                              borderRadius: BorderRadius.circular(
                                AppRadius.pill,
                              ),
                            ),
                            child: Text(
                              _roleLabel(user.role, l10n).toUpperCase(),
                              style: const TextStyle(
                                color: AppColors.yellow,
                                fontSize: 12,
                                fontWeight: FontWeight.w900,
                                letterSpacing: 1,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // ==========================================
                  // 🎯 BODY (Animé : Slide up + Fade tartib)
                  // ==========================================
                  Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // ---------- Section 1 : Infos ----------
                        _AnimatedEntrance(
                          animation: _getAnimation(0.2, 0.6),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              _SectionTitle(l10n.personalInfo),
                              const SizedBox(height: 12),
                              Container(
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(
                                    AppRadius.xl,
                                  ),
                                  boxShadow: AppShadow.soft,
                                ),
                                child: Column(
                                  children: [
                                    _ModernInfoTile(
                                      icon: Icons.person_outline_rounded,
                                      label: l10n.fullName,
                                      value: user.name,
                                    ),
                                    const Divider(
                                      height: 1,
                                      indent: 60,
                                      endIndent: 20,
                                      color: AppColors.surface,
                                    ),
                                    _ModernInfoTile(
                                      icon: Icons.email_outlined,
                                      label: l10n.email,
                                      value: user.email,
                                    ),
                                    const Divider(
                                      height: 1,
                                      indent: 60,
                                      endIndent: 20,
                                      color: AppColors.surface,
                                    ),
                                    _ModernInfoTile(
                                      icon: Icons.phone_outlined,
                                      label: l10n.phone,
                                      value: user.phone,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),

                        // ---------- Section 2 : Activités ----------
                        if (user.role == 'client') ...[
                          const SizedBox(height: 24),
                          _AnimatedEntrance(
                            animation: _getAnimation(0.3, 0.7),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                _SectionTitle(l10n.myActivities),
                                const SizedBox(height: 12),
                                Container(
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(
                                      AppRadius.xl,
                                    ),
                                    boxShadow: AppShadow.soft,
                                  ),
                                  child: _ModernActionTile(
                                    icon: Icons.receipt_long_rounded,
                                    label: l10n.myOrders,
                                    onTap: () {
                                      Navigator.of(context).push(
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const ClientOrdersScreen(),
                                        ),
                                      );
                                    },
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],

                        // ---------- Section 3 : Paramètres ----------
                        const SizedBox(height: 24),
                        _AnimatedEntrance(
                          animation: _getAnimation(0.4, 0.8),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              _SectionTitle(l10n.settings),
                              const SizedBox(height: 12),
                              Container(
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(
                                    AppRadius.xl,
                                  ),
                                  boxShadow: AppShadow.soft,
                                ),
                                child: Column(
                                  children: [
                                    _ModernActionTile(
                                      icon: Icons.notifications_none_rounded,
                                      label: l10n.notifications,
                                      trailing: Switch(
                                        value: _notificationsEnabled,
                                        activeThumbColor: AppColors.orangeDark,
                                        onChanged: (val) {
                                          setState(
                                            () => _notificationsEnabled = val,
                                          );
                                          ScaffoldMessenger.of(
                                            context,
                                          ).showSnackBar(
                                            SnackBar(
                                              content: Text(
                                                val
                                                    ? l10n.notificationsEnabled
                                                    : l10n.notificationsDisabled,
                                              ),
                                              duration: const Duration(
                                                seconds: 1,
                                              ),
                                            ),
                                          );
                                        },
                                      ),
                                      onTap: () {
                                        // Ken tenzel 3al blasa lkol, tbadal el switch
                                        setState(
                                          () => _notificationsEnabled =
                                              !_notificationsEnabled,
                                        );
                                      },
                                    ),
                                    const Divider(
                                      height: 1,
                                      indent: 60,
                                      endIndent: 20,
                                      color: AppColors.surface,
                                    ),
                                    _ModernActionTile(
                                      icon: Icons.language_rounded,
                                      label: l10n.language,
                                      trailingText: _languageLabel(
                                        localeProvider.locale.languageCode,
                                        l10n,
                                      ),
                                      onTap: () => _showLanguageDialog(context),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),

                        // ---------- Section 4 : Support ----------
                        const SizedBox(height: 24),
                        _AnimatedEntrance(
                          animation: _getAnimation(0.5, 0.9),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              _SectionTitle(l10n.support),
                              const SizedBox(height: 12),
                              Container(
                                decoration: BoxDecoration(
                                  color: Colors.white,
                                  borderRadius: BorderRadius.circular(
                                    AppRadius.xl,
                                  ),
                                  boxShadow: AppShadow.soft,
                                ),
                                child: _ModernActionTile(
                                  icon: Icons.help_outline_rounded,
                                  label: l10n.helpCenter,
                                  onTap: () {
                                    Navigator.of(context).push(
                                      MaterialPageRoute(
                                        builder: (_) =>
                                            const HelpCenterScreen(),
                                      ),
                                    );
                                  },
                                ),
                              ),
                            ],
                          ),
                        ),

                        // ---------- Logout ----------
                        const SizedBox(height: 32),
                        _AnimatedEntrance(
                          animation: _getAnimation(0.6, 1.0),
                          child: SizedBox(
                            width: double.infinity,
                            height: 56,
                            child: TextButton.icon(
                              onPressed: () => _confirmLogout(context),
                              style: TextButton.styleFrom(
                                backgroundColor: AppColors.danger.withValues(
                                  alpha: 0.1,
                                ),
                                foregroundColor: AppColors.danger,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(
                                    AppRadius.md,
                                  ),
                                ),
                              ),
                              icon: const Icon(Icons.logout_rounded, size: 20),
                              label: Text(
                                l10n.logout,
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                          ),
                        ),

                        const SizedBox(height: 24),
                        const Center(
                          child: Text(
                            'HawJeyek v1.0.0',
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.textTertiary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        const SizedBox(height: 40),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  void _showLanguageDialog(BuildContext context) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) {
        final l10n = AppLocalizations.of(sheetContext)!;
        final languageCode = sheetContext
            .watch<LocaleProvider>()
            .locale
            .languageCode;
        return Container(
          decoration: const BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
          ),
          child: SafeArea(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const SizedBox(height: 12),
                Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.grey.shade300,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
                const SizedBox(height: 20),
                Text(
                  l10n.chooseLanguage,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 20),
                _LangTile(
                  flag: '🇫🇷',
                  label: l10n.french,
                  isSelected: languageCode == 'fr',
                  onTap: () => _selectLanguage(sheetContext, 'fr'),
                ),
                _LangTile(
                  flag: '🇹🇳',
                  label: l10n.arabic,
                  isSelected: languageCode == 'ar',
                  onTap: () => _selectLanguage(sheetContext, 'ar'),
                ),
                _LangTile(
                  flag: '🇬🇧',
                  label: l10n.english,
                  isSelected: languageCode == 'en',
                  onTap: () => _selectLanguage(sheetContext, 'en'),
                ),
                const SizedBox(height: 20),
              ],
            ),
          ),
        );
      },
    );
  }

  Future<void> _selectLanguage(
    BuildContext context,
    String languageCode,
  ) async {
    try {
      await context.read<LocaleProvider>().setLanguage(languageCode);
      if (context.mounted) Navigator.of(context).pop();
    } catch (_) {
      if (!context.mounted) return;
      final l10n = AppLocalizations.of(context)!;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l10n.languageSaveError)));
    }
  }

  Future<void> _confirmLogout(BuildContext context) async {
    final l10n = AppLocalizations.of(context)!;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: Text(
          l10n.logoutQuestion,
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
        content: Text(l10n.logoutConfirmation),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(l10n.cancel),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.danger,
              minimumSize: const Size(100, 44),
            ),
            onPressed: () => Navigator.pop(context, true),
            child: Text(l10n.yes),
          ),
        ],
      ),
    );

    if (confirmed != true) return;
    if (!context.mounted) return;

    context.read<CartProvider>().clear();
    await context.read<AuthProvider>().logout();
    if (!context.mounted) return;

    Navigator.of(context).pushNamedAndRemoveUntil('/login', (route) => false);
  }

  String _roleLabel(String role, AppLocalizations l10n) {
    switch (role) {
      case 'client':
        return l10n.clientRole;
      case 'courier':
        return l10n.courierRole;
      case 'merchant':
        return l10n.merchantRole;
      case 'admin':
        return 'Admin';
      default:
        return role;
    }
  }

  String _languageLabel(String languageCode, AppLocalizations l10n) {
    switch (languageCode) {
      case 'ar':
        return l10n.arabic;
      case 'en':
        return l10n.english;
      default:
        return l10n.french;
    }
  }
}

// ==========================================
// 🎯 WIDGETS + ANIMATIONS
// ==========================================

class _AnimatedEntrance extends StatelessWidget {
  final Widget child;
  final Animation<double> animation;
  final double offsetY;

  const _AnimatedEntrance({
    required this.child,
    required this.animation,
    this.offsetY = 20,
  });

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: animation,
      child: SlideTransition(
        position: Tween<Offset>(
          begin: Offset(0, offsetY / 100),
          end: Offset.zero,
        ).animate(animation),
        child: child,
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String label;
  const _SectionTitle(this.label);

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: const TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w900,
        color: AppColors.textPrimary,
      ),
    );
  }
}

class _ModernInfoTile extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _ModernInfoTile({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: const BoxDecoration(
              color: AppColors.bg,
              shape: BoxShape.circle,
            ),
            child: Icon(icon, color: AppColors.textSecondary, size: 20),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textTertiary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  value,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ModernActionTile extends StatefulWidget {
  final IconData icon;
  final String label;
  final String? trailingText;
  final Widget? trailing;
  final VoidCallback onTap;

  const _ModernActionTile({
    required this.icon,
    required this.label,
    this.trailingText,
    this.trailing,
    required this.onTap,
  });

  @override
  State<_ModernActionTile> createState() => _ModernActionTileState();
}

class _ModernActionTileState extends State<_ModernActionTile> {
  bool _isPressed = false;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTapDown: (_) => setState(() => _isPressed = true),
      onTapUp: (_) {
        setState(() => _isPressed = false);
        widget.onTap();
      },
      onTapCancel: () => setState(() => _isPressed = false),
      child: AnimatedScale(
        scale: _isPressed ? 0.96 : 1.0,
        duration: const Duration(milliseconds: 100),
        child: Material(
          color: Colors.transparent,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: const BoxDecoration(
                    color: AppColors.bg,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    widget.icon,
                    color: AppColors.textPrimary,
                    size: 20,
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Text(
                    widget.label,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                if (widget.trailing != null)
                  widget.trailing!
                else if (widget.trailingText != null) ...[
                  Text(
                    widget.trailingText!,
                    style: const TextStyle(
                      color: AppColors.textTertiary,
                      fontWeight: FontWeight.w600,
                      fontSize: 14,
                    ),
                  ),
                  const SizedBox(width: 8),
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: AppColors.textTertiary,
                  ),
                ] else ...[
                  const Icon(
                    Icons.chevron_right_rounded,
                    color: AppColors.textTertiary,
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _LangTile extends StatelessWidget {
  final String flag;
  final String label;
  final bool isSelected;
  final VoidCallback onTap;

  const _LangTile({
    required this.flag,
    required this.label,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: Text(flag, style: const TextStyle(fontSize: 24)),
      title: Text(
        label,
        style: TextStyle(
          fontWeight: isSelected ? FontWeight.w900 : FontWeight.w600,
          color: isSelected ? AppColors.black : AppColors.textSecondary,
        ),
      ),
      trailing: isSelected
          ? const Icon(Icons.check_circle_rounded, color: AppColors.orangeDark)
          : null,
      onTap: onTap,
    );
  }
}
