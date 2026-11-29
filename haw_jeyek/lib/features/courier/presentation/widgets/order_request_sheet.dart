import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../data/models/courier_stats_model.dart';

class OrderRequestSheet extends StatefulWidget {
  final PendingOrderOffer offer;
  final Future<bool> Function(int etaMinutes) onAccept;
  final Future<void> Function() onReject;

  const OrderRequestSheet({
    super.key,
    required this.offer,
    required this.onAccept,
    required this.onReject,
  });

  static Future<bool?> show(
      BuildContext context, {
        required PendingOrderOffer offer,
        required Future<bool> Function(int etaMinutes) onAccept,
        required Future<void> Function() onReject,
      }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      isDismissible: false,
      enableDrag: false,
      backgroundColor: Colors.transparent,
      builder: (_) => OrderRequestSheet(
        offer: offer,
        onAccept: onAccept,
        onReject: onReject,
      ),
    );
  }

  @override
  State<OrderRequestSheet> createState() => _OrderRequestSheetState();
}

class _OrderRequestSheetState extends State<OrderRequestSheet> {
  late Timer _ticker;
  int _secondsLeft = 30;
  bool _processing = false;
  int _selectedEta = 20;

  @override
  void initState() {
    super.initState();
    _refreshSeconds();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      _refreshSeconds();
      if (_secondsLeft <= 0) {
        _ticker.cancel();
        _autoReject();
      } else {
        setState(() {});
      }
    });
  }

  void _refreshSeconds() {
    final remaining = widget.offer.expiresAt.difference(DateTime.now());
    _secondsLeft = remaining.inSeconds.clamp(0, 30);
  }

  @override
  void dispose() {
    _ticker.cancel();
    super.dispose();
  }

  Future<void> _autoReject() async {
    if (_processing) return;
    _processing = true;
    await widget.onReject();
    if (mounted) Navigator.of(context).pop(false);
  }

  Future<void> _accept() async {
    if (_processing) return;
    setState(() => _processing = true);
    final ok = await widget.onAccept(_selectedEta);
    if (!mounted) return;
    Navigator.of(context).pop(ok);
  }

  Future<void> _reject() async {
    if (_processing) return;
    setState(() => _processing = true);
    await widget.onReject();
    if (mounted) Navigator.of(context).pop(false);
  }

  @override
  Widget build(BuildContext context) {
    final offer = widget.offer;
    final progress = _secondsLeft / 30;
    final urgent = _secondsLeft <= 10;

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: Colors.grey.shade300,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
              ),
              const SizedBox(height: 18),

              // ---------- Header + Countdown ----------
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      gradient: AppColors.brandGradient,
                      borderRadius: BorderRadius.circular(14),
                      boxShadow: AppShadow.yellowGlow,
                    ),
                    child: const Icon(
                      Icons.delivery_dining_rounded,
                      color: Colors.black,
                      size: 24,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Nouvelle course !',
                          style: TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 17,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Réf. ${offer.reference}',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textTertiary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Stack(
                    alignment: Alignment.center,
                    children: [
                      SizedBox(
                        width: 52,
                        height: 52,
                        child: CircularProgressIndicator(
                          value: progress,
                          strokeWidth: 4,
                          backgroundColor: AppColors.surface,
                          color: urgent
                              ? AppColors.danger
                              : AppColors.orangeDark,
                        ),
                      ),
                      Text(
                        '$_secondsLeft',
                        style: TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 16,
                          color: urgent
                              ? AppColors.danger
                              : AppColors.orangeDark,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 20),

              // ---------- Route Info ----------
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: AppColors.bg,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                ),
                child: Column(
                  children: [
                    _routeRow(
                      icon: Icons.storefront_rounded,
                      color: AppColors.orangeDark,
                      title: offer.storeName,
                      subtitle: offer.storeAddress,
                    ),
                    Padding(
                      padding: const EdgeInsets.only(
                        left: 18,
                        top: 6,
                        bottom: 6,
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 2,
                            height: 14,
                            color: Colors.grey.shade300,
                          ),
                        ],
                      ),
                    ),
                    _routeRow(
                      icon: Icons.location_on_rounded,
                      color: AppColors.danger,
                      title: 'Livraison',
                      subtitle: offer.customerAddress,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // ---------- Stats ----------
              Row(
                children: [
                  Expanded(
                    child: _statTile(
                      icon: Icons.restaurant_menu_rounded,
                      value: '${offer.itemsCount}',
                      label: 'Articles',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _statTile(
                      icon: Icons.payments_rounded,
                      value: '${offer.deliveryFee.toStringAsFixed(2)} DT',
                      label: 'Gain',
                      highlight: true,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // ---------- ETA SELECTOR ----------
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: AppColors.bg,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(
                          Icons.timer_rounded,
                          color: AppColors.orangeDark,
                          size: 18,
                        ),
                        const SizedBox(width: 8),
                        const Text(
                          'Temps de livraison',
                          style: TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 13.5,
                          ),
                        ),
                        const Spacer(),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.black,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            '$_selectedEta min',
                            style: const TextStyle(
                              color: AppColors.yellow,
                              fontWeight: FontWeight.w900,
                              fontSize: 13,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Combien de temps pour livrer au client ?',
                      style: TextStyle(
                        fontSize: 11.5,
                        color: AppColors.textTertiary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 10),
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [10, 15, 20, 25, 30, 45].map((min) {
                          final selected = _selectedEta == min;
                          return Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: GestureDetector(
                              onTap: () =>
                                  setState(() => _selectedEta = min),
                              child: AnimatedContainer(
                                duration:
                                const Duration(milliseconds: 180),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 16,
                                  vertical: 10,
                                ),
                                decoration: BoxDecoration(
                                  color: selected
                                      ? AppColors.black
                                      : Colors.white,
                                  borderRadius: BorderRadius.circular(
                                    AppRadius.md,
                                  ),
                                  border: Border.all(
                                    color: selected
                                        ? AppColors.black
                                        : Colors.grey.shade200,
                                    width: 1.5,
                                  ),
                                ),
                                child: Text(
                                  '$min min',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w900,
                                    fontSize: 13,
                                    color: selected
                                        ? AppColors.yellow
                                        : AppColors.textPrimary,
                                  ),
                                ),
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 20),

              // ---------- Buttons ----------
              Row(
                children: [
                  Expanded(
                    child: SizedBox(
                      height: 54,
                      child: OutlinedButton(
                        onPressed: _processing ? null : _reject,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.danger,
                          side: const BorderSide(
                            color: AppColors.danger,
                            width: 1.5,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(
                              AppRadius.md,
                            ),
                          ),
                        ),
                        child: const Text(
                          'Refuser',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 2,
                    child: AppGradientButton(
                      label: _processing ? 'Patientez...' : 'Accepter',
                      icon: _processing ? null : Icons.check_rounded,
                      onPressed: _processing ? null : _accept,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _routeRow({
    required IconData icon,
    required Color color,
    required String title,
    required String subtitle,
  }) {
    return Row(
      children: [
        Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(icon, color: color, size: 18),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 14,
                ),
              ),
              Text(
                subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _statTile({
    required IconData icon,
    required String value,
    required String label,
    bool highlight = false,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
      decoration: BoxDecoration(
        color: highlight
            ? AppColors.yellow.withValues(alpha: 0.18)
            : AppColors.bg,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: highlight
            ? Border.all(color: AppColors.yellow, width: 1.5)
            : null,
      ),
      child: Column(
        children: [
          Icon(
            icon,
            color: highlight
                ? AppColors.orangeDark
                : AppColors.textPrimary,
            size: 20,
          ),
          const SizedBox(height: 6),
          Text(
            value,
            style: TextStyle(
              fontWeight: FontWeight.w900,
              fontSize: 13,
              color: highlight ? AppColors.orangeDark : null,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          Text(
            label,
            style: const TextStyle(
              fontSize: 10.5,
              color: AppColors.textTertiary,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}