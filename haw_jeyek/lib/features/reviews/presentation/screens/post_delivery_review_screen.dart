import 'package:flutter/material.dart';
import '../../data/repositories/review_repository.dart';
import '../widgets/review_dialog.dart';

class PostDeliveryReviewScreen extends StatefulWidget {
  final String orderId;
  final String storeName;
  final String courierName;
  final bool hasCourier;

  const PostDeliveryReviewScreen({
    super.key,
    required this.orderId,
    required this.storeName,
    required this.courierName,
    required this.hasCourier,
  });

  @override
  State<PostDeliveryReviewScreen> createState() =>
      _PostDeliveryReviewScreenState();
}

class _PostDeliveryReviewScreenState extends State<PostDeliveryReviewScreen> {
  final ReviewRepository _repository = ReviewRepository();

  Set<String> _reviewedTargets = {};
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final reviewed = await _repository.fetchReviewedTargets(widget.orderId);
      if (!mounted) return;
      setState(() {
        _reviewedTargets = reviewed;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loading = false);
    }
  }

  bool get _storeReviewed => _reviewedTargets.contains('store');
  bool get _courierReviewed => _reviewedTargets.contains('courier');
  bool get _allDone =>
      _storeReviewed && (!widget.hasCourier || _courierReviewed);

  Future<void> _openReview({
    required String targetType,
    required String targetName,
    required String title,
  }) async {
    final submitted = await ReviewDialog.show(
      context,
      orderId: widget.orderId,
      targetType: targetType,
      targetName: targetName,
      title: title,
    );
    if (submitted) _load();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: theme.colorScheme.surface,
      appBar: AppBar(
        title: const Text('Vos avis'),
        backgroundColor: Colors.transparent,
        elevation: 0,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Icon(
              Icons.rate_review_rounded,
              size: 64,
              color: Color(0xFFFFB300),
            ),
            const SizedBox(height: 12),
            Text(
              _allDone ? 'Merci pour vos avis !' : 'Comment ça s\'est passé ?',
              textAlign: TextAlign.center,
              style: theme.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              _allDone
                  ? 'Vos retours aident toute la communauté HawJeyek.'
                  : 'Vos retours aident à améliorer le service.',
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.grey.shade600),
            ),
            const SizedBox(height: 28),

            // Carte Restaurant
            _ReviewCard(
              icon: Icons.storefront_rounded,
              title: 'Le restaurant',
              subtitle: widget.storeName,
              reviewed: _storeReviewed,
              onTap: _storeReviewed
                  ? null
                  : () => _openReview(
                targetType: 'store',
                targetName: widget.storeName,
                title: 'Notez le restaurant',
              ),
            ),

            // Carte Livreur
            if (widget.hasCourier) ...[
              const SizedBox(height: 12),
              _ReviewCard(
                icon: Icons.delivery_dining_rounded,
                title: 'Le livreur',
                subtitle: widget.courierName,
                reviewed: _courierReviewed,
                onTap: _courierReviewed
                    ? null
                    : () => _openReview(
                  targetType: 'courier',
                  targetName: widget.courierName,
                  title: 'Notez le livreur',
                ),
              ),
            ],

            const Spacer(),

            FilledButton(
              onPressed: () {
                Navigator.of(context).pushNamedAndRemoveUntil(
                  '/client/home',
                      (route) => false,
                );
              },
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(52),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
              child: Text(_allDone ? 'Terminer' : 'Plus tard'),
            ),
          ],
        ),
      ),
    );
  }
}

class _ReviewCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final bool reviewed;
  final VoidCallback? onTap;

  const _ReviewCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.reviewed,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final disabled = onTap == null;

    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      elevation: 1,
      shadowColor: Colors.black12,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: (reviewed ? Colors.green : theme.colorScheme.primary)
                      .withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  reviewed ? Icons.check_circle_rounded : icon,
                  color:
                  reviewed ? Colors.green : theme.colorScheme.primary,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      reviewed ? 'Avis déjà envoyé' : subtitle,
                      style: TextStyle(
                        fontSize: 13,
                        color: reviewed
                            ? Colors.green
                            : Colors.grey.shade600,
                        fontWeight:
                        reviewed ? FontWeight.w700 : FontWeight.w400,
                      ),
                    ),
                  ],
                ),
              ),
              if (!disabled)
                Icon(
                  Icons.arrow_forward_ios_rounded,
                  size: 16,
                  color: Colors.grey.shade400,
                ),
            ],
          ),
        ),
      ),
    );
  }
}