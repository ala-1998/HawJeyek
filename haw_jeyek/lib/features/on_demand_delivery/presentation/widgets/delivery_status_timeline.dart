import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';

class DeliveryStatusTimeline extends StatelessWidget {
  final String currentStatus;
  final List<Map<String, dynamic>> statusHistory;

  const DeliveryStatusTimeline({
    super.key,
    required this.currentStatus,
    required this.statusHistory,
  });

  static const List<({String status, String label})> _steps = [
    (status: 'pending', label: 'Demande envoyée'),
    (status: 'offer_received', label: 'Offre reçue'),
    (status: 'accepted', label: 'Offre acceptée'),
    (status: 'picked_up', label: 'Colis récupéré'),
    (status: 'in_transit', label: 'En cours de livraison'),
    (status: 'delivered', label: 'Livrée'),
  ];

  @override
  Widget build(BuildContext context) {
    final currentIndex = _steps.indexWhere(
      (step) => step.status == currentStatus,
    );
    final lastRecordedIndex = _steps.indexWhere(
      (step) => step.status == _latestNonCancelledStatus(),
    );
    final activeIndex = currentIndex >= 0 ? currentIndex : lastRecordedIndex;

    return Column(
      children: [
        for (var index = 0; index < _steps.length; index++)
          _timelineStep(
            index: index,
            activeIndex: activeIndex,
            isCurrent: currentStatus == _steps[index].status,
            label: _steps[index].label,
            isLast: index == _steps.length - 1 && currentStatus != 'cancelled',
          ),
        if (currentStatus == 'cancelled')
          _timelineStep(
            index: _steps.length,
            activeIndex: _steps.length,
            isCurrent: true,
            label: 'Demande annulée',
            isLast: true,
            cancelled: true,
          ),
      ],
    );
  }

  String? _latestNonCancelledStatus() {
    for (final event in statusHistory.reversed) {
      final status = event['status']?.toString();
      if (status != null && status != 'cancelled') return status;
    }
    return null;
  }

  Widget _timelineStep({
    required int index,
    required int activeIndex,
    required bool isCurrent,
    required String label,
    required bool isLast,
    bool cancelled = false,
  }) {
    final passed = currentStatus == 'cancelled'
        ? index <= activeIndex
        : index < activeIndex;
    final color = cancelled
        ? AppColors.danger
        : passed
        ? AppColors.success
        : isCurrent
        ? AppColors.orangeDark
        : AppColors.textTertiary;

    return SizedBox(
      height: isLast ? 46 : 58,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 30,
            child: Column(
              children: [
                TweenAnimationBuilder<double>(
                  tween: Tween(begin: isCurrent ? 0.75 : 1, end: 1),
                  duration: const Duration(milliseconds: 450),
                  builder: (context, scale, child) =>
                      Transform.scale(scale: scale, child: child),
                  child: Container(
                    width: 24,
                    height: 24,
                    decoration: BoxDecoration(
                      color: passed
                          ? AppColors.success
                          : isCurrent
                          ? AppColors.yellow
                          : AppColors.surface,
                      shape: BoxShape.circle,
                      border: Border.all(color: color, width: 2),
                    ),
                    child: passed
                        ? const Icon(
                            Icons.check_rounded,
                            size: 16,
                            color: Colors.white,
                          )
                        : isCurrent
                        ? Icon(
                            cancelled ? Icons.close_rounded : Icons.circle,
                            size: cancelled ? 15 : 8,
                            color: cancelled ? Colors.white : AppColors.black,
                          )
                        : null,
                  ),
                ),
                if (!isLast)
                  Expanded(
                    child: Container(
                      width: 2,
                      color: passed ? AppColors.success : AppColors.surface,
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.md),
          Padding(
            padding: const EdgeInsets.only(top: 2),
            child: Text(
              label,
              style: TextStyle(
                color: color,
                fontSize: 13,
                fontWeight: isCurrent || passed
                    ? FontWeight.w800
                    : FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
