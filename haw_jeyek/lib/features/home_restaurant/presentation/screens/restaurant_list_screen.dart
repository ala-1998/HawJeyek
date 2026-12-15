import 'package:flutter/material.dart';

import '../../../../core/theme/app_theme.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../../data/models/promotion_model.dart';
import '../../data/models/store_model.dart';
import '../../data/repositories/promotion_repository.dart';
import '../../data/repositories/store_repository.dart';
import '../widgets/promo_carousel.dart';
import '../../../on_demand_delivery/presentation/screens/create_on_demand_delivery_screen.dart';
import 'restaurant_detail_screen.dart';

class RestaurantListScreen extends StatefulWidget {
  static const String routeName = '/restaurants';

  const RestaurantListScreen({super.key});

  @override
  State<RestaurantListScreen> createState() => _RestaurantListScreenState();
}

class _RestaurantListScreenState extends State<RestaurantListScreen> {
  final StoreRepository _repository = StoreRepository();
  final PromotionRepository _promotionRepository = PromotionRepository();
  final TextEditingController _searchController = TextEditingController();

  String _selectedCategory = 'all';
  List<StoreModel> _stores = const [];
  Set<String> _storeIdsWithPromo = const {};
  List<PromotionModel> _carouselPromotions = const [];
  bool _isLoading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadAll());
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadAll() async {
    await Future.wait([
      _loadStores(),
      _loadStoreIdsWithPromo(),
      _loadCarouselPromotions(),
    ]);
  }

  Future<void> _loadStores() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final stores = await _repository.fetchNearbyStores(
        category: _selectedCategory,
        search: _searchController.text.trim(),
      );
      if (!mounted) return;
      setState(() {
        _stores = stores;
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

  Future<void> _loadStoreIdsWithPromo() async {
    try {
      final ids = await _promotionRepository.fetchStoreIdsWithActivePromo();
      if (!mounted) return;
      setState(() => _storeIdsWithPromo = ids);
    } catch (_) {}
  }

  Future<void> _loadCarouselPromotions() async {
    try {
      final promos = await _promotionRepository.fetchAllActive();
      if (!mounted) return;
      setState(() => _carouselPromotions = promos);
    } catch (_) {}
  }

  List<({String key, String label, IconData icon})> _categories(
    AppLocalizations l10n,
  ) => [
    (key: 'all', label: l10n.categoryAll, icon: Icons.apps_rounded),
    (key: 'pizza', label: l10n.categoryPizza, icon: Icons.local_pizza_rounded),
    (key: 'sushi', label: l10n.categorySushi, icon: Icons.rice_bowl_rounded),
    (
      key: 'fastfood',
      label: l10n.categoryFastFood,
      icon: Icons.lunch_dining_rounded,
    ),
    (key: 'dessert', label: l10n.categoryDessert, icon: Icons.icecream_rounded),
    (key: 'drink', label: l10n.categoryDrinks, icon: Icons.local_drink_rounded),
  ];

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final categories = _categories(l10n);
    return Scaffold(
      backgroundColor: AppColors.bg,
      body: SafeArea(
        bottom: false,
        child: LayoutBuilder(
          builder: (context, constraints) {
            final isLandscape = constraints.maxWidth > constraints.maxHeight;
            return RefreshIndicator(
              onRefresh: _loadAll,
              color: AppColors.orangeDark,
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  // ==========================================
                  // 🎯 TOP SECTION (Blanc m3a radius men louta)
                  // ==========================================
                  SliverToBoxAdapter(
                    child: Container(
                      padding: EdgeInsets.only(bottom: isLandscape ? 10 : 20),
                      decoration: const BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.vertical(
                          bottom: Radius.circular(30),
                        ),
                      ),
                      child: Column(
                        children: [
                          // ---------- Header ----------
                          Padding(
                            padding: EdgeInsets.fromLTRB(
                              isLandscape ? 18 : 24,
                              isLandscape ? 8 : 16,
                              isLandscape ? 18 : 24,
                              isLandscape ? 10 : 20,
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        l10n.deliveryTo,
                                        style: TextStyle(
                                          fontSize: 12,
                                          color: AppColors.textTertiary,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Row(
                                        children: [
                                          Text(
                                            l10n.myLocation,
                                            style: TextStyle(
                                              fontWeight: FontWeight.w900,
                                              fontSize: 18,
                                              color: AppColors.black,
                                            ),
                                          ),
                                          SizedBox(width: 4),
                                          Icon(
                                            Icons.keyboard_arrow_down_rounded,
                                            color: AppColors.black,
                                          ),
                                        ],
                                      ),
                                    ],
                                  ),
                                ),
                                Container(
                                  width: 46,
                                  height: 46,
                                  decoration: BoxDecoration(
                                    color: AppColors.surface,
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                  child: const Icon(
                                    Icons.notifications_none_rounded,
                                    color: AppColors.black,
                                  ),
                                ),
                              ],
                            ),
                          ),

                          // ---------- Search ----------
                          Padding(
                            padding: EdgeInsets.symmetric(
                              horizontal: isLandscape ? 18 : 24,
                            ),
                            child: Container(
                              decoration: BoxDecoration(
                                color: AppColors.bg,
                                borderRadius: BorderRadius.circular(
                                  AppRadius.pill,
                                ),
                              ),
                              child: TextField(
                                controller: _searchController,
                                textInputAction: TextInputAction.search,
                                onSubmitted: (_) => _loadStores(),
                                decoration: InputDecoration(
                                  hintText: l10n.searchPlaceholder,
                                  hintStyle: const TextStyle(
                                    color: AppColors.textTertiary,
                                    fontSize: 14,
                                  ),
                                  prefixIcon: const Icon(
                                    Icons.search_rounded,
                                    color: AppColors.textSecondary,
                                  ),
                                  border: InputBorder.none,
                                  enabledBorder: InputBorder.none,
                                  focusedBorder: InputBorder.none,
                                  contentPadding: EdgeInsets.symmetric(
                                    vertical: isLandscape ? 10 : 16,
                                  ),
                                ),
                              ),
                            ),
                          ),

                          SizedBox(height: isLandscape ? 10 : 20),

                          // ---------- Catégories (Style Ronds) ----------
                          SizedBox(
                            height: isLandscape ? 78 : 104,
                            child: ListView.separated(
                              scrollDirection: Axis.horizontal,
                              padding: EdgeInsets.symmetric(
                                horizontal: isLandscape ? 18 : 24,
                              ),
                              itemCount: categories.length + 1,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(width: 16),
                              itemBuilder: (_, i) {
                                if (i == categories.length) {
                                  return SizedBox(
                                    width: 150,
                                    child: Material(
                                      color: AppColors.black,
                                      borderRadius: BorderRadius.circular(
                                        AppRadius.lg,
                                      ),
                                      child: InkWell(
                                        borderRadius: BorderRadius.circular(
                                          AppRadius.lg,
                                        ),
                                        onTap: () => Navigator.of(context).push(
                                          MaterialPageRoute<void>(
                                            builder: (_) =>
                                                const CreateOnDemandDeliveryScreen(),
                                          ),
                                        ),
                                        child: const Padding(
                                          padding: EdgeInsets.symmetric(
                                            horizontal: AppSpacing.md,
                                          ),
                                          child: Row(
                                            children: [
                                              Icon(
                                                Icons.local_shipping_rounded,
                                                color: AppColors.yellow,
                                                size: 26,
                                              ),
                                              SizedBox(width: AppSpacing.sm),
                                              Expanded(
                                                child: Text(
                                                  'Demander une livraison',
                                                  maxLines: 2,
                                                  style: TextStyle(
                                                    color: Colors.white,
                                                    fontSize: 11,
                                                    height: 1.2,
                                                    fontWeight: FontWeight.w900,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                    ),
                                  );
                                }
                                final cat = categories[i];
                                final isSelected = cat.key == _selectedCategory;
                                return GestureDetector(
                                  onTap: () {
                                    setState(() => _selectedCategory = cat.key);
                                    _loadStores();
                                  },
                                  child: Column(
                                    children: [
                                      Container(
                                        width: isLandscape ? 46 : 60,
                                        height: isLandscape ? 46 : 60,
                                        decoration: BoxDecoration(
                                          color: isSelected
                                              ? AppColors.yellow
                                              : AppColors.surface,
                                          shape: BoxShape.circle,
                                          boxShadow: isSelected
                                              ? AppShadow.yellowGlow
                                              : [],
                                        ),
                                        child: Icon(
                                          cat.icon,
                                          color: isSelected
                                              ? AppColors.black
                                              : AppColors.textSecondary,
                                          size: isLandscape ? 22 : 28,
                                        ),
                                      ),
                                      SizedBox(height: isLandscape ? 4 : 8),
                                      Text(
                                        cat.label,
                                        style: TextStyle(
                                          fontSize: isLandscape ? 10 : 12,
                                          fontWeight: isSelected
                                              ? FontWeight.w900
                                              : FontWeight.w600,
                                          color: isSelected
                                              ? AppColors.black
                                              : AppColors.textSecondary,
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // ==========================================
                  // 🎯 CARROUSEL PROMOTIONS
                  // ==========================================
                  if (_carouselPromotions.isNotEmpty)
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: EdgeInsets.only(top: isLandscape ? 10 : 20),
                        child: PromoCarousel(
                          promotions: _carouselPromotions,
                          onTap: (promo) {
                            if (promo.storeId.isNotEmpty) {
                              Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => RestaurantDetailScreen(
                                    storeId: promo.storeId,
                                    storeName: promo.storeName,
                                  ),
                                ),
                              );
                            }
                          },
                        ),
                      ),
                    ),

                  // ==========================================
                  // 🎯 CONTENU (Liste des restaurants)
                  // ==========================================
                  if (_isLoading)
                    const SliverFillRemaining(
                      hasScrollBody: false,
                      child: Center(
                        child: CircularProgressIndicator(
                          color: AppColors.orangeDark,
                        ),
                      ),
                    )
                  else if (_error != null)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: _ErrorView(message: _error!, onRetry: _loadAll),
                    )
                  else if (_stores.isEmpty)
                    SliverFillRemaining(
                      hasScrollBody: false,
                      child: Center(child: Text(l10n.noRestaurantsFound)),
                    )
                  else ...[
                    // Titre
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: EdgeInsets.fromLTRB(
                          24,
                          isLandscape ? 12 : 24,
                          24,
                          isLandscape ? 8 : 16,
                        ),
                        child: Row(
                          children: [
                            Text(
                              l10n.popularRestaurants,
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w900,
                                letterSpacing: -0.5,
                              ),
                            ),
                            const Spacer(),
                            Text(
                              l10n.restaurantResultCount(_stores.length),
                              style: const TextStyle(
                                fontSize: 13,
                                color: AppColors.textTertiary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    SliverPadding(
                      padding: EdgeInsets.fromLTRB(
                        isLandscape ? 18 : 24,
                        0,
                        isLandscape ? 18 : 24,
                        40,
                      ),
                      sliver: isLandscape
                          ? SliverGrid.builder(
                              itemCount: _stores.length,
                              gridDelegate:
                                  const SliverGridDelegateWithMaxCrossAxisExtent(
                                    maxCrossAxisExtent: 440,
                                    mainAxisExtent: 138,
                                    crossAxisSpacing: 12,
                                    mainAxisSpacing: 12,
                                  ),
                              itemBuilder: (_, i) {
                                final store = _stores[i];
                                return _LandscapeStoreCard(
                                  store: store,
                                  hasPromo: _storeIdsWithPromo.contains(
                                    store.id,
                                  ),
                                  onTap: () => Navigator.of(context).push(
                                    MaterialPageRoute(
                                      builder: (_) => RestaurantDetailScreen(
                                        storeId: store.id,
                                        storeName: store.name,
                                      ),
                                    ),
                                  ),
                                );
                              },
                            )
                          : SliverList.builder(
                              itemCount: _stores.length,
                              itemBuilder: (_, i) {
                                final store = _stores[i];
                                return Padding(
                                  padding: const EdgeInsets.only(bottom: 20),
                                  child: _ModernStoreCard(
                                    store: store,
                                    hasPromo: _storeIdsWithPromo.contains(
                                      store.id,
                                    ),
                                    onTap: () => Navigator.of(context).push(
                                      MaterialPageRoute(
                                        builder: (_) => RestaurantDetailScreen(
                                          storeId: store.id,
                                          storeName: store.name,
                                        ),
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                    ),
                  ],
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

// ==========================================
// 🎯 CARTE RESTAURANT MODERNE (Vertical)
// ==========================================
class _ModernStoreCard extends StatelessWidget {
  final StoreModel store;
  final bool hasPromo;
  final VoidCallback onTap;

  const _ModernStoreCard({
    required this.store,
    required this.hasPromo,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppRadius.xl),
          boxShadow: AppShadow.soft,
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // --- Image avec Badges ---
            Stack(
              children: [
                SizedBox(
                  width: double.infinity,
                  height: 160,
                  child: store.image.isEmpty
                      ? Container(
                          color: AppColors.surface,
                          child: const Icon(
                            Icons.restaurant_rounded,
                            size: 50,
                            color: AppColors.textTertiary,
                          ),
                        )
                      : Image.network(
                          store.image,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) =>
                              Container(color: AppColors.surface),
                        ),
                ),

                // Badge PROMO
                if (hasPromo)
                  Positioned(
                    top: 12,
                    left: 12,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        gradient: AppColors.brandGradient,
                        borderRadius: BorderRadius.circular(8),
                        boxShadow: AppShadow.soft,
                      ),
                      child: Text(
                        l10n.promo,
                        style: TextStyle(
                          color: Colors.black,
                          fontSize: 11,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  ),

                // Badge Ouvert / Fermé
                Positioned(
                  top: 12,
                  right: 12,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: store.isOpen == false
                          ? AppColors.danger
                          : AppColors.success,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      store.isOpen == false ? l10n.closed : l10n.open,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                ),

                // Dégradé noir en bas de l'image pour bien lire
                Positioned(
                  bottom: 0,
                  left: 0,
                  right: 0,
                  child: Container(
                    height: 40,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        colors: [
                          Colors.transparent,
                          Colors.black.withValues(alpha: 0.4),
                        ],
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                      ),
                    ),
                  ),
                ),
              ],
            ),

            // --- Infos Restaurant ---
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Nom + Note
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          store.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 17,
                            letterSpacing: -0.3,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.yellow.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.star_rounded,
                              size: 16,
                              color: AppColors.orangeDark,
                            ),
                            const SizedBox(width: 4),
                            Text(
                              store.rating.toStringAsFixed(1),
                              style: const TextStyle(
                                fontWeight: FontWeight.w900,
                                fontSize: 13,
                                color: AppColors.orangeDark,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),

                  // Catégorie
                  Text(
                    store.category,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.textSecondary,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                  const SizedBox(height: 12),

                  // Temps + Frais
                  Row(
                    children: [
                      _infoChip(
                        Icons.access_time_rounded,
                        '${store.deliveryTimeMin} min',
                      ),
                      const SizedBox(width: 8),
                      _infoChip(
                        Icons.delivery_dining_rounded,
                        '${store.deliveryFee.toStringAsFixed(1)} DT',
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _infoChip(IconData icon, String text) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        children: [
          Icon(icon, size: 14, color: AppColors.textPrimary),
          const SizedBox(width: 6),
          Text(
            text,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

class _LandscapeStoreCard extends StatelessWidget {
  final StoreModel store;
  final bool hasPromo;
  final VoidCallback onTap;

  const _LandscapeStoreCard({
    required this.store,
    required this.hasPromo,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(AppRadius.lg),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Row(
          children: [
            SizedBox(
              width: 82,
              height: double.infinity,
              child: store.image.isEmpty
                  ? const ColoredBox(
                      color: AppColors.surface,
                      child: Icon(
                        Icons.restaurant_rounded,
                        color: AppColors.textTertiary,
                      ),
                    )
                  : Image.network(
                      store.image,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) =>
                          const ColoredBox(color: AppColors.surface),
                    ),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            store.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                        const SizedBox(width: 4),
                        const Icon(
                          Icons.star_rounded,
                          size: 14,
                          color: AppColors.orangeDark,
                        ),
                        Text(
                          store.rating.toStringAsFixed(1),
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: AppColors.orangeDark,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      store.category,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const Spacer(),
                    Row(
                      children: [
                        if (hasPromo) ...[
                          Text(
                            l10n.promo,
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w900,
                              color: AppColors.orangeDark,
                            ),
                          ),
                          const SizedBox(width: 8),
                        ],
                        Expanded(
                          child: Text(
                            store.isOpen == false ? l10n.closed : l10n.open,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: store.isOpen == false
                                  ? AppColors.danger
                                  : AppColors.success,
                            ),
                          ),
                        ),
                        Text(
                          '${store.deliveryTimeMin} min',
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ErrorView extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const _ErrorView({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Center(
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
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: onRetry,
              style: FilledButton.styleFrom(
                minimumSize: const Size(160, 48),
                backgroundColor: AppColors.black,
              ),
              child: Text(l10n.retry),
            ),
          ],
        ),
      ),
    );
  }
}
