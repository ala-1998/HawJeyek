import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../order_cart/presentation/providers/cart_provider.dart';
import '../../../order_cart/presentation/widgets/cart_floating_button.dart';
import '../../data/models/promotion_model.dart';
import '../../data/models/store_model.dart';
import '../../data/repositories/promotion_repository.dart';
import '../../data/repositories/store_repository.dart';
import '../widgets/promotion_banner.dart';

List<MenuItemModel> applyPromotionsToMenu(
  List<MenuItemModel> menu,
  List<PromotionModel> promotions,
) {
  return menu.map((item) {
    for (final promotion in promotions) {
      if (!promotion.title.toLowerCase().contains(item.name.toLowerCase())) {
        continue;
      }
      final discount = RegExp(
        r'(\d+(?:[.,]\d+)?)\s*%',
      ).firstMatch(promotion.discountLabel);
      if (discount == null) continue;
      final percentage = double.tryParse(
        discount.group(1)!.replaceAll(',', '.'),
      );
      if (percentage == null || percentage <= 0 || percentage >= 100) {
        continue;
      }
      return item.withPromo(
        MenuItemPromo(
          price: item.price * (1 - percentage / 100),
          isActive: promotion.isActive,
        ),
      );
    }
    return item;
  }).toList();
}

class RestaurantDetailScreen extends StatefulWidget {
  final String storeId;
  final String storeName;

  const RestaurantDetailScreen({
    super.key,
    required this.storeId,
    required this.storeName,
  });

  @override
  State<RestaurantDetailScreen> createState() => _RestaurantDetailScreenState();
}

class _RestaurantDetailScreenState extends State<RestaurantDetailScreen> {
  final StoreRepository _repository = StoreRepository();
  final PromotionRepository _promotionRepository = PromotionRepository();

  StoreModel? _store;
  List<MenuItemModel> _menu = const [];
  List<PromotionModel> _promotions = const [];
  bool _isLoading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      // 1) Charger le menu + le store (comme avant)
      final result = await _repository.fetchStoreMenu(widget.storeId);

      // 2) Charger les promos (silencieux si erreur)
      List<PromotionModel> promos = const [];
      try {
        promos = await _promotionRepository.fetchByStore(widget.storeId);
      } catch (_) {
        promos = const [];
      }
      final menuWithPromos = applyPromotionsToMenu(result.menu, promos);

      if (!mounted) return;
      setState(() {
        _store = result.store;
        _menu = menuWithPromos;
        _promotions = promos;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        backgroundColor: AppColors.bg,
        body: Center(
          child: CircularProgressIndicator(color: AppColors.orangeDark),
        ),
      );
    }

    if (_error != null) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.error_outline_rounded,
                  size: 52,
                  color: AppColors.danger,
                ),
                const SizedBox(height: 12),
                Text(_error!, textAlign: TextAlign.center),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _load,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(160, 48),
                    backgroundColor: AppColors.black,
                  ),
                  child: const Text('Réessayer'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final store = _store!;
    final categories = <String, List<MenuItemModel>>{};
    for (final item in _menu) {
      categories.putIfAbsent(item.category, () => []).add(item);
    }

    return Scaffold(
      backgroundColor: AppColors.bg,
      floatingActionButton: const CartFloatingButton(),
      body: CustomScrollView(
        slivers: [
          // ---------- Hero header ----------
          SliverAppBar(
            expandedHeight: 240,
            pinned: true,
            backgroundColor: Colors.white,
            surfaceTintColor: Colors.transparent,
            leading: Padding(
              padding: const EdgeInsets.all(8),
              child: _circleButton(onTap: () => Navigator.of(context).pop()),
            ),
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(
                fit: StackFit.expand,
                children: [
                  if (store.image.isNotEmpty)
                    Image.network(
                      store.image,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) =>
                          Container(color: AppColors.surface),
                    )
                  else
                    Container(color: AppColors.surface),
                  const DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [Colors.transparent, Colors.black54],
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        stops: [0.5, 1],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          // ---------- Info Store ----------
          SliverToBoxAdapter(
            child: Container(
              color: Colors.white,
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          store.name,
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                      if (store.isOpen)
                        const AppBadge(
                          text: 'OUVERT',
                          bg: AppColors.success,
                          icon: Icons.check_circle_rounded,
                        )
                      else
                        const AppBadge(text: 'FERMÉ', bg: AppColors.danger),
                    ],
                  ),
                  const SizedBox(height: 6),
                  if (store.description.isNotEmpty)
                    Text(
                      store.description,
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 13.5,
                      ),
                    ),
                  const SizedBox(height: 14),

                  Row(
                    children: [
                      _statBox(
                        Icons.star_rounded,
                        store.rating.toStringAsFixed(1),
                        '${store.rating}',
                        color: AppColors.yellow,
                      ),
                      const SizedBox(width: 8),
                      _statBox(
                        Icons.access_time_rounded,
                        '${store.deliveryTimeMin} min',
                        'Livraison',
                        color: AppColors.info,
                      ),
                      const SizedBox(width: 8),
                      _statBox(
                        Icons.delivery_dining_rounded,
                        '${store.deliveryFee.toStringAsFixed(1)} DT',
                        'Frais',
                        color: AppColors.orangeDark,
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),

          // ---------- Promotions du restaurant ----------
          if (_promotions.isNotEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      '🎉 Promotions en cours',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                    const SizedBox(height: 10),
                    ..._promotions.map((p) => PromotionBanner(promo: p)),
                  ],
                ),
              ),
            ),

          const SliverToBoxAdapter(child: SizedBox(height: 8)),

          // ---------- Menu par catégorie ----------
          for (final entry in categories.entries) ...[
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 12),
                child: Text(
                  _prettifyCategory(entry.key),
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              sliver: SliverList.builder(
                itemCount: entry.value.length,
                itemBuilder: (_, i) => Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: _MenuItemCard(
                    item: entry.value[i],
                    onAdd: () => _openCustomization(entry.value[i]),
                  ),
                ),
              ),
            ),
          ],

          const SliverToBoxAdapter(child: SizedBox(height: 100)),
        ],
      ),
    );
  }

  Widget _circleButton({required VoidCallback onTap}) {
    return Material(
      color: Colors.white,
      shape: const CircleBorder(),
      elevation: 2,
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: const Padding(
          padding: EdgeInsets.all(10),
          child: Icon(Icons.arrow_back_rounded, size: 22),
        ),
      ),
    );
  }

  Widget _statBox(IconData icon, String value, String label, {Color? color}) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 10),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(AppRadius.md),
        ),
        child: Column(
          children: [
            Icon(icon, size: 18, color: color ?? AppColors.textPrimary),
            const SizedBox(height: 4),
            Text(
              value,
              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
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
      ),
    );
  }

  String _prettifyCategory(String raw) {
    if (raw.isEmpty) return 'Menu';
    return raw[0].toUpperCase() + raw.substring(1);
  }

  Future<void> _openCustomization(MenuItemModel item) async {
    List<MenuOptionChoice> selectedOptions = const [];

    if (item.options.isNotEmpty) {
      final result = await showModalBottomSheet<List<MenuOptionChoice>>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => _OptionsModal(item: item),
      );
      if (result == null) return;
      selectedOptions = result;
    }

    if (!mounted) return;
    final cart = context.read<CartProvider>();

    if (!cart.isEmpty && !cart.isFromStore(widget.storeId)) {
      final confirm = await showDialog<bool>(
        context: context,
        builder: (_) => AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppRadius.lg),
          ),
          title: const Text(
            'Panier existant',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
          content: const Text(
            'Votre panier contient des articles d\'un autre restaurant. Le vider ?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Annuler'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: AppColors.black),
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Remplacer'),
            ),
          ],
        ),
      );
      if (confirm != true) return;
      cart.clear();
    }

    try {
      cart.addItem(
        storeId: widget.storeId,
        storeName: _store?.name ?? widget.storeName,
        menuItem: item,
        selectedOptions: selectedOptions,
      );
      _showAddedSnack(item.name);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Erreur : $e'),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  void _showAddedSnack(String name) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            const Icon(
              Icons.check_circle_rounded,
              color: AppColors.success,
              size: 20,
            ),
            const SizedBox(width: 10),
            Expanded(child: Text('$name ajouté au panier')),
          ],
        ),
        backgroundColor: AppColors.black,
        duration: const Duration(seconds: 1),
      ),
    );
  }
}

// ---------- Menu item card ----------

class _MenuItemCard extends StatelessWidget {
  final MenuItemModel item;
  final VoidCallback onAdd;

  const _MenuItemCard({required this.item, required this.onAdd});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.lg),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (item.image.isNotEmpty)
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: SizedBox(
                width: 90,
                height: 90,
                child: Image.network(
                  item.image,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => Container(
                    color: AppColors.surface,
                    child: const Icon(
                      Icons.restaurant_rounded,
                      color: AppColors.textTertiary,
                    ),
                  ),
                ),
              ),
            )
          else
            Container(
              width: 90,
              height: 90,
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(14),
              ),
              child: const Icon(
                Icons.restaurant_rounded,
                color: AppColors.textTertiary,
              ),
            ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  item.description,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12.5,
                    color: AppColors.textSecondary,
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    MenuItemPrice(item: item),
                    const Spacer(),
                    GestureDetector(
                      onTap: onAdd,
                      child: Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          gradient: AppColors.brandGradient,
                          borderRadius: BorderRadius.circular(12),
                          boxShadow: AppShadow.yellowGlow,
                        ),
                        child: const Icon(
                          Icons.add_rounded,
                          color: Colors.black,
                          size: 22,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class MenuItemPrice extends StatelessWidget {
  final MenuItemModel item;

  const MenuItemPrice({super.key, required this.item});

  @override
  Widget build(BuildContext context) {
    if (!item.hasActivePromo) {
      return Text(
        '${item.price.toStringAsFixed(2)} DT',
        style: const TextStyle(
          fontWeight: FontWeight.w900,
          fontSize: 15,
          color: AppColors.orangeDark,
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          '${item.promo!.price.toStringAsFixed(2)} DT',
          style: const TextStyle(
            fontWeight: FontWeight.w900,
            fontSize: 15,
            color: AppColors.orangeDark,
          ),
        ),
        Text(
          '${item.price.toStringAsFixed(2)} DT',
          style: const TextStyle(
            fontSize: 12,
            color: AppColors.textSecondary,
            decoration: TextDecoration.lineThrough,
          ),
        ),
      ],
    );
  }
}

// ---------- Options Modal ----------

class _OptionsModal extends StatefulWidget {
  final MenuItemModel item;

  const _OptionsModal({required this.item});

  @override
  State<_OptionsModal> createState() => _OptionsModalState();
}

class _OptionsModalState extends State<_OptionsModal> {
  final Map<String, Set<int>> _selected = {};

  @override
  void initState() {
    super.initState();
    for (final group in widget.item.options) {
      _selected[group.name] = <int>{};
    }
  }

  bool _isGroupValid(MenuOptionGroup group) {
    final selectedCount = _selected[group.name]?.length ?? 0;
    return selectedCount >= group.minSelectable &&
        selectedCount <= group.maxSelectable;
  }

  double get _totalPrice {
    double total = widget.item.price;
    for (final group in widget.item.options) {
      final indices = _selected[group.name] ?? {};
      for (final i in indices) {
        total += group.choices[i].price;
      }
    }
    return total;
  }

  void _toggle(MenuOptionGroup group, int index) {
    if (index < 0 ||
        index >= group.choices.length ||
        !group.choices[index].isActive) {
      return;
    }

    final set = _selected[group.name]!;
    setState(() {
      if (group.multiSelect) {
        if (set.contains(index)) {
          set.remove(index);
        } else if (set.length < group.maxSelectable) {
          set.add(index);
        }
      } else {
        if (set.contains(index)) {
          set.remove(index);
        } else {
          set
            ..clear()
            ..add(index);
        }
      }
    });
  }

  void _confirm() {
    final invalid = widget.item.options
        .where((g) => !_isGroupValid(g))
        .map((g) => g.name)
        .toList();

    if (invalid.isNotEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Respectez les limites de sélection : ${invalid.join(', ')}',
          ),
          backgroundColor: AppColors.danger,
        ),
      );
      return;
    }

    final choices = <MenuOptionChoice>[];
    for (final group in widget.item.options) {
      final indices = _selected[group.name] ?? {};
      for (final i in indices) {
        choices.add(group.choices[i]);
      }
    }
    Navigator.of(context).pop(choices);
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      padding: EdgeInsets.only(bottom: bottomInset),
      child: SafeArea(
        top: false,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 10),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.grey.shade300,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
            const SizedBox(height: 16),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.item.name,
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                        const SizedBox(height: 2),
                        const Text(
                          'Personnalisez votre plat',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textTertiary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.close_rounded),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final group in widget.item.options) ...[
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              group.name,
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          if (group.required)
                            const AppBadge(
                              text: 'OBLIGATOIRE',
                              bg: AppColors.danger,
                            ),
                        ],
                      ),
                      Padding(
                        padding: const EdgeInsets.only(top: 3),
                        child: Text(
                          'Choisissez ${group.minSelectable} à ${group.maxSelectable}',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textTertiary,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      for (int i = 0; i < group.choices.length; i++) ...[
                        Builder(
                          builder: (context) {
                            final choice = group.choices[i];
                            final selected = (_selected[group.name] ?? {})
                                .contains(i);
                            final atMaximum =
                                (_selected[group.name]?.length ?? 0) >=
                                group.maxSelectable;
                            return _OptionRow(
                              label: choice.name,
                              price: choice.price,
                              selected: selected,
                              multiSelect: group.multiSelect,
                              disabled:
                                  !choice.isActive || (!selected && atMaximum),
                              onTap: () => _toggle(group, i),
                            );
                          },
                        ),
                      ],
                      const SizedBox(height: 12),
                    ],
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
              child: AppGradientButton(
                label: 'Ajouter • ${_totalPrice.toStringAsFixed(2)} DT',
                icon: Icons.shopping_cart_rounded,
                onPressed: widget.item.options.every(_isGroupValid)
                    ? _confirm
                    : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _OptionRow extends StatelessWidget {
  final String label;
  final double price;
  final bool selected;
  final bool multiSelect;
  final bool disabled;
  final VoidCallback onTap;

  const _OptionRow({
    required this.label,
    required this.price,
    required this.selected,
    required this.multiSelect,
    this.disabled = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: disabled ? null : onTap,
      behavior: HitTestBehavior.opaque,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 4),
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 12),
        decoration: BoxDecoration(
          color: disabled
              ? Colors.grey.shade100
              : selected
              ? AppColors.yellow.withValues(alpha: 0.12)
              : AppColors.surface,
          borderRadius: BorderRadius.circular(AppRadius.md),
          border: Border.all(
            color: selected
                ? AppColors.orangeDark
                : disabled
                ? Colors.grey.shade200
                : Colors.transparent,
            width: 1.5,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 22,
              height: 22,
              decoration: BoxDecoration(
                color: selected ? AppColors.black : Colors.white,
                borderRadius: BorderRadius.circular(multiSelect ? 6 : 100),
                border: Border.all(
                  color: selected ? AppColors.black : Colors.grey.shade300,
                  width: 1.5,
                ),
              ),
              child: selected
                  ? const Icon(
                      Icons.check_rounded,
                      size: 14,
                      color: AppColors.yellow,
                    )
                  : null,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                label,
                style: const TextStyle(
                  fontWeight: FontWeight.w600,
                  fontSize: 14,
                ).copyWith(color: disabled ? Colors.grey.shade500 : null),
              ),
            ),
            if (!disabled && price > 0)
              Text(
                '+ ${price.toStringAsFixed(2)} DT',
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  color: AppColors.orangeDark,
                ),
              ),
            if (!selected && !disabled && price <= 0) const SizedBox.shrink(),
            if (disabled)
              const Text(
                'Indisponible',
                style: TextStyle(
                  fontSize: 11,
                  color: AppColors.textTertiary,
                  fontWeight: FontWeight.w700,
                ),
              ),
          ],
        ),
      ),
    );
  }
}
