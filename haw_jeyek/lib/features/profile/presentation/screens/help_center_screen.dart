import 'package:flutter/material.dart';
import '../../../../core/theme/app_theme.dart';

class HelpCenterScreen extends StatelessWidget {
  const HelpCenterScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        title: const Text('Centre d\'aide', style: TextStyle(fontWeight: FontWeight.w900)),
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Comment pouvons-nous vous aider ?',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 16),

            // FAQ
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(AppRadius.lg),
              ),
              child: Column(
                children: [
                  _FaqTile(
                    question: 'Comment suivre ma commande ?',
                    answer: 'Une fois votre commande validée, vous pouvez suivre le livreur en temps réel depuis l\'onglet "Mes commandes".',
                  ),
                  const Divider(height: 1),
                  _FaqTile(
                    question: 'Quels sont les modes de paiement ?',
                    answer: 'Vous pouvez payer en espèces (Cash à la livraison) ou par carte bancaire directement dans l\'application.',
                  ),
                  const Divider(height: 1),
                  _FaqTile(
                    question: 'Comment annuler une commande ?',
                    answer: 'Vous pouvez annuler gratuitement tant que le restaurant n\'a pas encore accepté votre commande.',
                  ),
                  const Divider(height: 1),
                  _FaqTile(
                    question: 'Comment contacter le livreur ?',
                    answer: 'Lorsque votre commande est en cours de livraison, un bouton "Chat" apparaît sur l\'écran de suivi.',
                  ),
                ],
              ),
            ),

            const SizedBox(height: 30),
            const Text(
              'Besoin de plus d\'aide ?',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 12),

            // Contact Buttons
            _ContactButton(
              icon: Icons.phone_in_talk_rounded,
              label: 'Appeler le support',
              subtitle: '+216 70 000 000',
              onTap: () {},
            ),
            const SizedBox(height: 10),
            _ContactButton(
              icon: Icons.email_rounded,
              label: 'Envoyer un email',
              subtitle: 'support@hawjeyek.tn',
              onTap: () {},
            ),
          ],
        ),
      ),
    );
  }
}

class _FaqTile extends StatelessWidget {
  final String question;
  final String answer;

  const _FaqTile({required this.question, required this.answer});

  @override
  Widget build(BuildContext context) {
    return Theme(
      data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
      child: ExpansionTile(
        title: Text(
          question,
          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
        ),
        iconColor: AppColors.orangeDark,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            child: Text(
              answer,
              style: const TextStyle(color: AppColors.textSecondary, height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}

class _ContactButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final String subtitle;
  final VoidCallback onTap;

  const _ContactButton({
    required this.icon,
    required this.label,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(AppRadius.lg),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.yellow.withValues(alpha: 0.2),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, color: AppColors.orangeDark),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                    const SizedBox(height: 2),
                    Text(subtitle, style: const TextStyle(color: AppColors.textSecondary, fontSize: 13)),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right_rounded, color: AppColors.textTertiary),
            ],
          ),
        ),
      ),
    );
  }
}