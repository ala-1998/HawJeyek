import 'package:flutter/material.dart';
import '../../data/repositories/review_repository.dart';
import 'rating_stars.dart';

class ReviewDialog extends StatefulWidget {
  final String orderId;
  final String targetType; // 'store' | 'courier' | 'customer'
  final String targetName;
  final String title;
  final List<String>? predefinedTags;

  const ReviewDialog({
    super.key,
    required this.orderId,
    required this.targetType,
    required this.targetName,
    required this.title,
    this.predefinedTags,
  });

  /// Affiche la modal et renvoie `true` si l'avis a été soumis.
  static Future<bool> show(
      BuildContext context, {
        required String orderId,
        required String targetType,
        required String targetName,
        required String title,
        List<String>? predefinedTags,
      }) async {
    final result = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      isDismissible: true,
      backgroundColor: Colors.transparent,
      builder: (_) => ReviewDialog(
        orderId: orderId,
        targetType: targetType,
        targetName: targetName,
        title: title,
        predefinedTags: predefinedTags,
      ),
    );
    return result ?? false;
  }

  @override
  State<ReviewDialog> createState() => _ReviewDialogState();
}

class _ReviewDialogState extends State<ReviewDialog> {
  final ReviewRepository _repository = ReviewRepository();
  final TextEditingController _commentController = TextEditingController();

  int _rating = 0;
  final Set<String> _selectedTags = {};
  bool _submitting = false;

  List<String> get _tags {
    if (widget.predefinedTags != null) return widget.predefinedTags!;
    switch (widget.targetType) {
      case 'store':
        return const [
          'Bonne qualité',
          'Rapide',
          'Emballage soigné',
          'Portion généreuse',
          'Pas assez chaud',
        ];
      case 'courier':
        return const [
          'Très rapide',
          'Poli',
          'Bien emballé',
          'Retard',
          'Difficile à joindre',
        ];
      case 'customer':
        return const [
          'Facile à joindre',
          'Adresse claire',
          'Poli',
          'Attente longue',
        ];
      default:
        return const [];
    }
  }

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_rating == 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Veuillez sélectionner une note.'),
          backgroundColor: Colors.orange,
        ),
      );
      return;
    }

    setState(() => _submitting = true);

    try {
      await _repository.submitReview(
        orderId: widget.orderId,
        targetType: widget.targetType,
        rating: _rating,
        comment: _commentController.text.trim(),
        tags: _selectedTags.toList(),
      );

      if (!mounted) return;
      setState(() => _submitting = false);
      Navigator.of(context).pop(true);

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Merci pour votre avis !'),
          backgroundColor: Colors.green,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Erreur : ${e.toString()}'),
          backgroundColor: Colors.redAccent,
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Handle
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
              const SizedBox(height: 16),

              // Header
              Text(
                widget.title,
                textAlign: TextAlign.center,
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                widget.targetName,
                textAlign: TextAlign.center,
                style: TextStyle(color: Colors.grey.shade600),
              ),
              const SizedBox(height: 20),

              // Étoiles
              Center(
                child: RatingStars(
                  rating: _rating,
                  size: 42,
                  onChanged: (v) => setState(() => _rating = v),
                ),
              ),
              const SizedBox(height: 8),
              Center(
                child: Text(
                  _rating == 0
                      ? 'Touchez pour noter'
                      : _ratingLabel(_rating),
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: _rating == 0
                        ? Colors.grey.shade500
                        : theme.colorScheme.primary,
                  ),
                ),
              ),
              const SizedBox(height: 24),

              // Tags
              if (_tags.isNotEmpty) ...[
                Text(
                  'Ce qui s\'est bien passé ?',
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: _tags.map((tag) {
                    final selected = _selectedTags.contains(tag);
                    return FilterChip(
                      label: Text(tag),
                      selected: selected,
                      onSelected: (value) {
                        setState(() {
                          if (value) {
                            _selectedTags.add(tag);
                          } else {
                            _selectedTags.remove(tag);
                          }
                        });
                      },
                      selectedColor: theme.colorScheme.primary.withValues(alpha: 0.15),
                      checkmarkColor: theme.colorScheme.primary,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(20),
                        side: BorderSide(
                          color: selected
                              ? theme.colorScheme.primary
                              : Colors.grey.shade300,
                        ),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 20),
              ],

              // Commentaire
              Text(
                'Laissez un commentaire (optionnel)',
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _commentController,
                maxLines: 4,
                maxLength: 500,
                textInputAction: TextInputAction.newline,
                decoration: InputDecoration(
                  hintText: 'Partagez votre expérience...',
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                  filled: true,
                  fillColor: Colors.grey.withValues(alpha: 0.04),
                ),
              ),
              const SizedBox(height: 8),

              // Boutons
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: _submitting
                          ? null
                          : () => Navigator.of(context).pop(false),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size.fromHeight(52),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: const Text('Plus tard'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 2,
                    child: FilledButton(
                      onPressed: _submitting ? null : _submit,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(52),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                      child: _submitting
                          ? const SizedBox(
                        height: 22,
                        width: 22,
                        child: CircularProgressIndicator(
                          strokeWidth: 2.4,
                          color: Colors.white,
                        ),
                      )
                          : const Text(
                        'Envoyer',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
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

  String _ratingLabel(int rating) {
    switch (rating) {
      case 1:
        return 'Très mauvais 😞';
      case 2:
        return 'Mauvais 😕';
      case 3:
        return 'Correct 🙂';
      case 4:
        return 'Très bien 😃';
      case 5:
        return 'Excellent 🤩';
      default:
        return '';
    }
  }
}