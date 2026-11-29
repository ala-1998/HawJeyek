import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';

class DeliveryOrderCard extends StatelessWidget {
  final String typeLabel;
  final String reference;
  final String description;
  final String pickupLabel;
  final String pickupAddress;
  final String dropoffLabel;
  final String dropoffAddress;
  final String statusLabel;
  final Color statusColor;
  final double? distanceKm;
  final double? price;
  final VoidCallback? onTap;
  final Widget? action;

  const DeliveryOrderCard({
    super.key,
    required this.typeLabel,
    required this.reference,
    required this.description,
    required this.pickupLabel,
    required this.pickupAddress,
    required this.dropoffLabel,
    required this.dropoffAddress,
    required this.statusLabel,
    required this.statusColor,
    this.distanceKm,
    this.price,
    this.onTap,
    this.action,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.card,
      borderRadius: BorderRadius.circular(AppRadius.lg),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      reference,
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  _badge(typeLabel, AppColors.black),
                ],
              ),
              const SizedBox(height: AppSpacing.sm),
              Text(
                description,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                  height: 1.35,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              _routeRow(
                Icons.trip_origin_rounded,
                AppColors.orangeDark,
                pickupLabel,
                pickupAddress,
              ),
              const Padding(
                padding: EdgeInsets.only(left: 8, top: 3, bottom: 3),
                child: SizedBox(
                  height: 12,
                  child: VerticalDivider(
                    width: 1,
                    thickness: 1,
                    color: AppColors.textTertiary,
                  ),
                ),
              ),
              _routeRow(
                Icons.location_on_rounded,
                AppColors.success,
                dropoffLabel,
                dropoffAddress,
              ),
              const SizedBox(height: AppSpacing.md),
              Wrap(
                spacing: AppSpacing.sm,
                runSpacing: AppSpacing.sm,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  _badge(statusLabel, statusColor),
                  if (distanceKm != null)
                    _badge(
                      '${distanceKm!.toStringAsFixed(1)} km',
                      AppColors.info,
                    ),
                  if (price != null)
                    _badge(
                      '${price!.toStringAsFixed(2)} DT',
                      AppColors.orangeDark,
                    ),
                ],
              ),
              if (action != null) ...[
                const SizedBox(height: AppSpacing.md),
                action!,
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _routeRow(IconData icon, Color color, String label, String address) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 16, color: color),
        const SizedBox(width: AppSpacing.sm),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  color: AppColors.textSecondary,
                  fontSize: 10,
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(
                address,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: AppColors.textPrimary,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _badge(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 10,
          fontWeight: FontWeight.w900,
        ),
      ),
    );
  }
}
