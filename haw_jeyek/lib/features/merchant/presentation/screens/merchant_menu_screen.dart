import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_theme.dart';
import '../../data/models/merchant_menu_item_model.dart';
import '../providers/merchant_menu_provider.dart';

class MerchantMenuScreen extends StatefulWidget {
  final String storeId;
  final String storeName;
  final bool embedded;

  const MerchantMenuScreen({
    super.key,
    required this.storeId,
    required this.storeName,
    this.embedded = false,
  });

  @override
  State<MerchantMenuScreen> createState() => _MerchantMenuScreenState();
}

class _MerchantMenuScreenState extends State<MerchantMenuScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      context.read<MerchantMenuProvider>().load(widget.storeId);
    });
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<MerchantMenuProvider>();

    return Scaffold(
      backgroundColor: AppColors.bg,
      appBar: AppBar(
        backgroundColor: AppColors.bg,
        automaticallyImplyLeading: false,
        leading: widget.embedded
            ? null
            : IconButton(
                icon: const Icon(Icons.arrow_back_rounded),
                onPressed: () => Navigator.of(context).pop(),
              ),
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'Menu',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18),
            ),
            Text(
              widget.storeName,
              style: const TextStyle(
                fontSize: 11.5,
                color: AppColors.textTertiary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => context.read<MerchantMenuProvider>().refresh(),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openFormSheet(null),
        backgroundColor: AppColors.black,
        foregroundColor: AppColors.yellow,
        icon: const Icon(Icons.add_rounded),
        label: const Text(
          'Ajouter',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
      ),
      body: SafeArea(
        child: provider.loading && provider.items.isEmpty
            ? const Center(
                child: CircularProgressIndicator(color: AppColors.orangeDark),
              )
            : provider.items.isEmpty
            ? _emptyState()
            : RefreshIndicator(
                onRefresh: () => context.read<MerchantMenuProvider>().refresh(),
                color: AppColors.orangeDark,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
                  children: [
                    for (final entry in provider.grouped.entries) ...[
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Row(
                          children: [
                            Text(
                              _prettifyCategory(entry.key),
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.yellow,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                '${entry.value.length}',
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w900,
                                  color: Colors.black,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      for (final item in entry.value)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: _MenuItemCard(
                            item: item,
                            onEdit: () => _openFormSheet(item),
                            onDelete: () => _confirmDelete(item),
                            onToggle: (v) async {
                              final ok = await context
                                  .read<MerchantMenuProvider>()
                                  .toggleAvailability(item.id, v);
                              if (!ok && mounted) {
                                _showError();
                              }
                            },
                          ),
                        ),
                    ],
                  ],
                ),
              ),
      ),
    );
  }

  Widget _emptyState() {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      children: [
        SizedBox(height: MediaQuery.of(context).size.height * 0.15),
        Center(
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: AppColors.yellow.withValues(alpha: 0.15),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.restaurant_menu_rounded,
                  size: 48,
                  color: AppColors.orangeDark,
                ),
              ),
              const SizedBox(height: 16),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 40),
                child: Text(
                  'Aucun plat pour le moment.\nAjoutez votre premier plat !',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 14,
                    height: 1.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  String _prettifyCategory(String raw) {
    if (raw.isEmpty) return 'Général';
    return raw[0].toUpperCase() + raw.substring(1);
  }

  Future<void> _openFormSheet(MerchantMenuItemModel? existing) async {
    final result = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _MenuItemFormSheet(existing: existing),
    );
    if (result == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(existing == null ? 'Plat ajouté' : 'Plat modifié'),
          backgroundColor: AppColors.success,
        ),
      );
    }
  }

  Future<void> _confirmDelete(MerchantMenuItemModel item) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.lg),
        ),
        title: const Text(
          'Supprimer le plat ?',
          style: TextStyle(fontWeight: FontWeight.w900),
        ),
        content: Text('"${item.name}" sera définitivement supprimé.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Annuler'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.danger,
              minimumSize: const Size(100, 44),
            ),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Supprimer'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;

    final success = await context.read<MerchantMenuProvider>().deleteItem(
      item.id,
    );
    if (!mounted) return;
    if (success) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Plat supprimé'),
          backgroundColor: AppColors.success,
        ),
      );
    } else {
      _showError();
    }
  }

  void _showError() {
    final err = context.read<MerchantMenuProvider>().error;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(err ?? 'Une erreur est survenue'),
        backgroundColor: AppColors.danger,
      ),
    );
  }
}

// ---------- Menu Item Card ----------

class _MenuItemCard extends StatelessWidget {
  final MerchantMenuItemModel item;
  final VoidCallback onEdit;
  final VoidCallback onDelete;
  final ValueChanged<bool> onToggle;

  const _MenuItemCard({
    required this.item,
    required this.onEdit,
    required this.onDelete,
    required this.onToggle,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: item.isAvailable
            ? null
            : Border.all(color: AppColors.danger.withValues(alpha: 0.3)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Image
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              width: 76,
              height: 76,
              child: item.image.isEmpty
                  ? Container(
                      color: AppColors.surface,
                      child: const Icon(
                        Icons.restaurant_rounded,
                        color: AppColors.textTertiary,
                      ),
                    )
                  : Image.network(
                      item.image,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => Container(
                        color: AppColors.surface,
                        child: const Icon(
                          Icons.broken_image_outlined,
                          color: AppColors.textTertiary,
                        ),
                      ),
                    ),
            ),
          ),
          const SizedBox(width: 12),

          // Infos
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        item.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 15,
                        ),
                      ),
                    ),
                    if (!item.isAvailable)
                      const AppBadge(text: 'RUPTURE', bg: AppColors.danger),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  item.description,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Text(
                      '${item.price.toStringAsFixed(2)} DT',
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 14.5,
                        color: AppColors.orangeDark,
                      ),
                    ),
                    const Spacer(),
                    // Actions
                    _ActionBtn(icon: Icons.edit_rounded, onTap: onEdit),
                    const SizedBox(width: 6),
                    _ActionBtn(
                      icon: Icons.delete_outline_rounded,
                      onTap: onDelete,
                      danger: true,
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                // Toggle availability
                GestureDetector(
                  onTap: () => onToggle(!item.isAvailable),
                  child: Row(
                    children: [
                      Transform.scale(
                        scale: 0.8,
                        child: Switch(
                          value: item.isAvailable,
                          onChanged: onToggle,
                          activeThumbColor: AppColors.success,
                          materialTapTargetSize:
                              MaterialTapTargetSize.shrinkWrap,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        item.isAvailable ? 'Disponible' : 'Rupture',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: item.isAvailable
                              ? AppColors.success
                              : AppColors.danger,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ActionBtn extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  final bool danger;

  const _ActionBtn({
    required this.icon,
    required this.onTap,
    this.danger = false,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: danger
          ? AppColors.danger.withValues(alpha: 0.1)
          : AppColors.surface,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Padding(
          padding: const EdgeInsets.all(8),
          child: Icon(
            icon,
            size: 18,
            color: danger ? AppColors.danger : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }
}

// ---------- Form Sheet ----------

class _MenuItemFormSheet extends StatefulWidget {
  final MerchantMenuItemModel? existing;

  const _MenuItemFormSheet({this.existing});

  @override
  State<_MenuItemFormSheet> createState() => _MenuItemFormSheetState();
}

class _MenuItemFormSheetState extends State<_MenuItemFormSheet> {
  final _formKey = GlobalKey<FormState>();
  late final TextEditingController _nameCtrl;
  late final TextEditingController _descCtrl;
  late final TextEditingController _priceCtrl;
  late final TextEditingController _imageCtrl;
  late final TextEditingController _categoryCtrl;

  bool _isAvailable = true;
  final List<_OptionGroupDraft> _optionGroups = [];

  @override
  void initState() {
    super.initState();
    final ex = widget.existing;
    _nameCtrl = TextEditingController(text: ex?.name ?? '');
    _descCtrl = TextEditingController(text: ex?.description ?? '');
    _priceCtrl = TextEditingController(
      text: ex != null ? ex.price.toStringAsFixed(2) : '',
    );
    _imageCtrl = TextEditingController(text: ex?.image ?? '');
    _categoryCtrl = TextEditingController(text: ex?.category ?? 'general');
    _isAvailable = ex?.isAvailable ?? true;

    // Charger les options existantes
    if (ex != null) {
      for (final g in ex.options) {
        _optionGroups.add(
          _OptionGroupDraft(
            name: g.name,
            required: g.required,
            multiSelect: g.multiSelect,
            choices: g.choices
                .map((c) => _ChoiceDraft(name: c.name, price: c.price))
                .toList(),
          ),
        );
      }
    }
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _descCtrl.dispose();
    _priceCtrl.dispose();
    _imageCtrl.dispose();
    _categoryCtrl.dispose();
    super.dispose();
  }

  void _addGroup() {
    setState(() {
      _optionGroups.add(
        _OptionGroupDraft(
          name: '',
          required: false,
          multiSelect: false,
          choices: [_ChoiceDraft(name: '', price: 0)],
        ),
      );
    });
  }

  void _removeGroup(int index) {
    setState(() => _optionGroups.removeAt(index));
  }

  void _addChoice(int groupIndex) {
    setState(() {
      _optionGroups[groupIndex].choices.add(_ChoiceDraft(name: '', price: 0));
    });
  }

  void _removeChoice(int groupIndex, int choiceIndex) {
    setState(() {
      if (_optionGroups[groupIndex].choices.length > 1) {
        _optionGroups[groupIndex].choices.removeAt(choiceIndex);
      }
    });
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    // Valide les options
    for (int i = 0; i < _optionGroups.length; i++) {
      final g = _optionGroups[i];
      if (g.nameCtrl.text.trim().isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Option ${i + 1} : nom requis'),
            backgroundColor: AppColors.danger,
          ),
        );
        return;
      }
      for (final c in g.choices) {
        if (c.nameCtrl.text.trim().isEmpty) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('Option "${g.nameCtrl.text}" : choix vide'),
              backgroundColor: AppColors.danger,
            ),
          );
          return;
        }
      }
    }

    final provider = context.read<MerchantMenuProvider>();
    final price = double.tryParse(_priceCtrl.text.replaceAll(',', '.')) ?? 0;

    // Prépare les options pour l'API
    final optionsPayload = _optionGroups.map((g) {
      return {
        'name': g.nameCtrl.text.trim(),
        'required': g.required,
        'multiSelect': g.multiSelect,
        'choices': g.choices.map((c) {
          return {
            'name': c.nameCtrl.text.trim(),
            'price':
                double.tryParse(c.priceCtrl.text.replaceAll(',', '.')) ?? 0,
          };
        }).toList(),
      };
    }).toList();

    final ok = widget.existing == null
        ? await provider.createItem(
            name: _nameCtrl.text.trim(),
            description: _descCtrl.text.trim(),
            price: price,
            image: _imageCtrl.text.trim(),
            category: _categoryCtrl.text.trim(),
            isAvailable: _isAvailable,
            options: optionsPayload,
          )
        : await provider.updateItem(
            id: widget.existing!.id,
            name: _nameCtrl.text.trim(),
            description: _descCtrl.text.trim(),
            price: price,
            image: _imageCtrl.text.trim(),
            category: _categoryCtrl.text.trim(),
            isAvailable: _isAvailable,
            options: optionsPayload,
          );

    if (!mounted) return;
    if (ok) {
      Navigator.pop(context, true);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(provider.error ?? 'Erreur'),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<MerchantMenuProvider>();
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final isEdit = widget.existing != null;

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          child: Form(
            key: _formKey,
            child: Column(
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
                const SizedBox(height: 16),
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        gradient: AppColors.brandGradient,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(
                        isEdit ? Icons.edit_rounded : Icons.add_rounded,
                        color: Colors.black,
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            isEdit ? 'Modifier le plat' : 'Nouveau plat',
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          Text(
                            isEdit
                                ? 'Modifiez les informations'
                                : 'Remplissez les informations',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textTertiary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 20),

                // Infos de base
                TextFormField(
                  controller: _nameCtrl,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Nom du plat',
                    prefixIcon: Icon(Icons.restaurant_menu_rounded),
                  ),
                  validator: (v) {
                    if (v == null || v.trim().length < 2) {
                      return 'Nom requis (min. 2 car.)';
                    }
                    return null;
                  },
                ),
                const SizedBox(height: 12),

                TextFormField(
                  controller: _descCtrl,
                  maxLines: 3,
                  textCapitalization: TextCapitalization.sentences,
                  decoration: const InputDecoration(
                    labelText: 'Description',
                    prefixIcon: Padding(
                      padding: EdgeInsets.only(bottom: 40),
                      child: Icon(Icons.description_outlined),
                    ),
                  ),
                  validator: (v) {
                    if (v == null || v.trim().length < 3) {
                      return 'Description requise';
                    }
                    return null;
                  },
                ),
                const SizedBox(height: 12),

                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _priceCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Prix (DT)',
                          prefixIcon: Icon(Icons.payments_outlined),
                        ),
                        validator: (v) {
                          if (v == null || v.trim().isEmpty) return 'Requis';
                          final p = double.tryParse(v.replaceAll(',', '.'));
                          if (p == null || p < 0) return 'Invalide';
                          return null;
                        },
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _categoryCtrl,
                        decoration: const InputDecoration(
                          labelText: 'Catégorie',
                          prefixIcon: Icon(Icons.category_outlined),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                TextFormField(
                  controller: _imageCtrl,
                  keyboardType: TextInputType.url,
                  decoration: const InputDecoration(
                    labelText: 'URL de l\'image',
                    prefixIcon: Icon(Icons.image_outlined),
                  ),
                ),
                const SizedBox(height: 16),

                // Disponibilité
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _isAvailable
                            ? Icons.check_circle_rounded
                            : Icons.cancel_rounded,
                        color: _isAvailable
                            ? AppColors.success
                            : AppColors.danger,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _isAvailable ? 'Disponible' : 'Rupture de stock',
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 14,
                              ),
                            ),
                            Text(
                              _isAvailable
                                  ? 'Visible par les clients'
                                  : 'Masqué du menu',
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Switch(
                        value: _isAvailable,
                        onChanged: (v) => setState(() => _isAvailable = v),
                        activeThumbColor: AppColors.success,
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 24),

                // ============ SECTION OPTIONS ============
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: AppColors.yellow.withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(
                        Icons.tune_rounded,
                        color: AppColors.orangeDark,
                        size: 18,
                      ),
                    ),
                    const SizedBox(width: 10),
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Options de personnalisation',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          Text(
                            'Taille, sauces, extras...',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: AppColors.textTertiary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                    TextButton.icon(
                      onPressed: _addGroup,
                      icon: const Icon(Icons.add_rounded, size: 18),
                      label: const Text(
                        'Ajouter',
                        style: TextStyle(fontWeight: FontWeight.w800),
                      ),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.orangeDark,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                if (_optionGroups.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: AppColors.bg,
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      border: Border.all(
                        color: Colors.grey.shade200,
                        style: BorderStyle.solid,
                      ),
                    ),
                    child: const Column(
                      children: [
                        Icon(
                          Icons.tune_rounded,
                          color: AppColors.textTertiary,
                          size: 32,
                        ),
                        SizedBox(height: 8),
                        Text(
                          'Aucune option.\nEx: "Taille" (Moyenne / Grande)',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: AppColors.textSecondary,
                            fontSize: 12.5,
                            height: 1.4,
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  ...List.generate(_optionGroups.length, (gi) {
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 14),
                      child: _OptionGroupEditor(
                        index: gi,
                        group: _optionGroups[gi],
                        onRemove: () => _removeGroup(gi),
                        onAddChoice: () => _addChoice(gi),
                        onRemoveChoice: (ci) => _removeChoice(gi, ci),
                        onChanged: () => setState(() {}),
                      ),
                    );
                  }),

                const SizedBox(height: 24),

                AppGradientButton(
                  label: provider.saving
                      ? 'Enregistrement...'
                      : (isEdit ? 'Enregistrer' : 'Ajouter le plat'),
                  icon: provider.saving ? null : Icons.check_rounded,
                  onPressed: provider.saving ? null : _submit,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// ============ DRAFTS ============

class _OptionGroupDraft {
  final TextEditingController nameCtrl;
  bool required;
  bool multiSelect;
  final List<_ChoiceDraft> choices;

  _OptionGroupDraft({
    required String name,
    required this.required,
    required this.multiSelect,
    required this.choices,
  }) : nameCtrl = TextEditingController(text: name);
}

class _ChoiceDraft {
  final TextEditingController nameCtrl;
  final TextEditingController priceCtrl;

  _ChoiceDraft({required String name, required double price})
    : nameCtrl = TextEditingController(text: name),
      priceCtrl = TextEditingController(
        text: price > 0 ? price.toStringAsFixed(2) : '',
      );
}

// ============ OPTION GROUP EDITOR ============

class _OptionGroupEditor extends StatelessWidget {
  final int index;
  final _OptionGroupDraft group;
  final VoidCallback onRemove;
  final VoidCallback onAddChoice;
  final void Function(int choiceIndex) onRemoveChoice;
  final VoidCallback onChanged;

  const _OptionGroupEditor({
    required this.index,
    required this.group,
    required this.onRemove,
    required this.onAddChoice,
    required this.onRemoveChoice,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.bg,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        border: Border.all(color: Colors.grey.shade200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header du groupe
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.black,
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(
                  'Option ${index + 1}',
                  style: const TextStyle(
                    color: AppColors.yellow,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
              const Spacer(),
              IconButton(
                onPressed: onRemove,
                icon: const Icon(Icons.delete_outline_rounded, size: 20),
                style: IconButton.styleFrom(
                  foregroundColor: AppColors.danger,
                  padding: const EdgeInsets.all(6),
                  minimumSize: const Size(32, 32),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),

          // Nom du groupe
          TextField(
            controller: group.nameCtrl,
            textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(
              hintText: 'Ex : Taille, Sauce, Extras',
              isDense: true,
              contentPadding: EdgeInsets.symmetric(
                horizontal: 12,
                vertical: 14,
              ),
            ),
          ),
          const SizedBox(height: 10),

          // Switches
          Row(
            children: [
              Expanded(
                child: _miniSwitch(
                  label: 'Obligatoire',
                  value: group.required,
                  onChanged: (v) {
                    group.required = v;
                    onChanged();
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _miniSwitch(
                  label: 'Multi-choix',
                  value: group.multiSelect,
                  onChanged: (v) {
                    group.multiSelect = v;
                    onChanged();
                  },
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Choix
          Row(
            children: [
              const Text(
                'Choix',
                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800),
              ),
              const Spacer(),
              TextButton.icon(
                onPressed: onAddChoice,
                icon: const Icon(Icons.add_rounded, size: 16),
                label: const Text(
                  'Choix',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
                ),
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.orangeDark,
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  minimumSize: const Size(0, 32),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),

          ...List.generate(group.choices.length, (ci) {
            final c = group.choices[ci];
            return Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  Expanded(
                    flex: 2,
                    child: TextField(
                      controller: c.nameCtrl,
                      decoration: const InputDecoration(
                        hintText: 'Ex : Grande',
                        isDense: true,
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 12,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: TextField(
                      controller: c.priceCtrl,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      decoration: const InputDecoration(
                        hintText: '+DT',
                        isDense: true,
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 12,
                        ),
                      ),
                    ),
                  ),
                  if (group.choices.length > 1)
                    IconButton(
                      onPressed: () => onRemoveChoice(ci),
                      icon: const Icon(
                        Icons.remove_circle_outline_rounded,
                        size: 18,
                      ),
                      style: IconButton.styleFrom(
                        foregroundColor: AppColors.danger,
                        padding: const EdgeInsets.all(6),
                        minimumSize: const Size(32, 32),
                      ),
                    ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }

  Widget _miniSwitch({
    required String label,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: value ? AppColors.yellow.withValues(alpha: 0.15) : Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(
          color: value ? AppColors.yellow : Colors.grey.shade200,
          width: 1.5,
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: value ? FontWeight.w900 : FontWeight.w700,
                color: value ? AppColors.orangeDark : AppColors.textSecondary,
              ),
            ),
          ),
          Transform.scale(
            scale: 0.75,
            child: Switch(
              value: value,
              onChanged: onChanged,
              activeThumbColor: AppColors.orangeDark,
              materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
          ),
        ],
      ),
    );
  }
}
