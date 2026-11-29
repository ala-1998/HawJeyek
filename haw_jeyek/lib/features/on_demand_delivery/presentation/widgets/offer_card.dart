import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../data/models/delivery_offer_model.dart';

class OfferCard extends StatefulWidget {
  final DeliveryOfferModel offer;
  final Future<void> Function() onAccept;
  final Future<void> Function() onReject;

  const OfferCard({
    super.key,
    required this.offer,
    required this.onAccept,
    required this.onReject,
  });

  @override
  State<OfferCard> createState() => _OfferCardState();
}

class _OfferCardState extends State<OfferCard> {
  bool _busy = false;

  Future<void> _accept() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: const Text(
          'Accepter cette offre ?',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        content: Text(
          'Le prix sera de ${widget.offer.amount.toStringAsFixed(2)} DT. '
          'Les autres offres seront refusées.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Retour'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.yellow,
              foregroundColor: AppColors.black,
            ),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Accepter'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    await _run(widget.onAccept);
  }

  Future<void> _reject() => _run(widget.onReject);

  Future<void> _run(Future<void> Function() action) async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      await action();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final offer = widget.offer;
    final canChoose = offer.status == 'pending';

    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        boxShadow: AppShadow.soft,
        border: Border.all(color: AppColors.surface),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 25,
                backgroundColor: AppColors.surface,
                backgroundImage:
                    offer.courierAvatar == null || offer.courierAvatar!.isEmpty
                    ? null
                    : NetworkImage(offer.courierAvatar!),
                onBackgroundImageError:
                    offer.courierAvatar == null || offer.courierAvatar!.isEmpty
                    ? null
                    : (_, _) {},
                child:
                    offer.courierAvatar == null || offer.courierAvatar!.isEmpty
                    ? const Icon(
                        Icons.person_rounded,
                        color: AppColors.textSecondary,
                      )
                    : null,
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      offer.courierName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        const Icon(
                          Icons.star_rounded,
                          size: 17,
                          color: AppColors.orange,
                        ),
                        const SizedBox(width: 3),
                        Text(
                          offer.courierRating == null
                              ? 'Nouvel utilisateur'
                              : offer.courierRating!.toStringAsFixed(1),
                          style: const TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '${offer.amount.toStringAsFixed(2)} DT',
                    style: const TextStyle(
                      color: AppColors.orangeDark,
                      fontSize: 19,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  if (!canChoose) ...[
                    const SizedBox(height: 4),
                    _statusBadge(offer.status),
                  ],
                ],
              ),
            ],
          ),
          if (offer.message != null && offer.message!.trim().isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            Text(
              '« ${offer.message} »',
              style: const TextStyle(
                color: AppColors.textSecondary,
                fontStyle: FontStyle.italic,
                height: 1.4,
              ),
            ),
          ],
          if (canChoose) ...[
            const SizedBox(height: AppSpacing.lg),
            Row(
              children: [
                Expanded(
                  child: FilledButton(
                    onPressed: _busy ? null : _accept,
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.yellow,
                      foregroundColor: AppColors.black,
                      minimumSize: const Size.fromHeight(46),
                    ),
                    child: _busy
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('Accepter'),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy ? null : _reject,
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(46),
                      foregroundColor: AppColors.textSecondary,
                      side: const BorderSide(color: AppColors.textTertiary),
                    ),
                    child: const Text('Refuser'),
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _statusBadge(String status) {
    final accepted = status == 'accepted';
    final label = switch (status) {
      'accepted' => 'Acceptée',
      'rejected' => 'Refusée',
      'expired' => 'Expirée',
      _ => status,
    };
    final color = accepted ? AppColors.success : AppColors.textSecondary;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(AppRadius.pill),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 10,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}
