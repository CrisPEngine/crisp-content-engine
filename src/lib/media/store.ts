import { projectArticleStatus, type ArticleReadStatus } from '@/lib/articles/articleRead';
import type { ArticleListItem } from '@/lib/articles/meta';
import type { ArticleRecord } from '@/lib/articles/types';
import type { AssetCollectionRecord, AssetLink, AssetSelectionSignal, ContentAssetRecord } from './types';
import { createSupabaseNativeContentStore } from './supabaseStore';

export type NativeContentStore = {
	saveAsset(asset: ContentAssetRecord): Promise<ContentAssetRecord>;
	getAsset(ownerUserId: string, id: string): Promise<ContentAssetRecord | null>;
	listAssets(ownerUserId: string, brandId?: string): Promise<ContentAssetRecord[]>;
	deleteAsset(ownerUserId: string, id: string): Promise<void>;
	saveLink(link: AssetLink): Promise<AssetLink>;
	listLinks(ownerUserId: string, targetType: string, targetId: string): Promise<AssetLink[]>;
	listLinksForAsset(ownerUserId: string, assetId: string): Promise<AssetLink[]>;
	removeLink(ownerUserId: string, assetId: string, targetType: string, targetId: string): Promise<void>;
	saveCollection(collection: AssetCollectionRecord): Promise<AssetCollectionRecord>;
	listCollections(ownerUserId: string, brandId: string): Promise<AssetCollectionRecord[]>;
	deleteCollection(ownerUserId: string, id: string): Promise<void>;
	saveSelectionSignal(signal: AssetSelectionSignal): Promise<AssetSelectionSignal>;
	listSelectionSignals(ownerUserId: string, brandId: string, limit?: number): Promise<AssetSelectionSignal[]>;
	saveArticle(article: ArticleRecord, options?: { expectedRevisionId?: string }): Promise<ArticleRecord>;
	getArticle(ownerUserId: string, id: string): Promise<ArticleRecord | null>;
	/** Revision and job stage only. The body and version history are not returned. */
	getArticleStatus(ownerUserId: string, id: string): Promise<ArticleReadStatus | null>;
	listArticles(ownerUserId: string, brandId?: string): Promise<ArticleRecord[]>;
	listArticleCards(ownerUserId: string, brandId?: string): Promise<ArticleListItem[]>;
	deleteArticle(ownerUserId: string, id: string): Promise<void>;
};

export function createMemoryNativeContentStore(): NativeContentStore {
	const assets = new Map<string, ContentAssetRecord>();
	const links: AssetLink[] = [];
	const articles = new Map<string, ArticleRecord>();
	const savedRevisionIds = new Map<string, string | null>();
	const collections = new Map<string, AssetCollectionRecord>();
	const signals: AssetSelectionSignal[] = [];
	return {
		async saveAsset(asset) {
			assets.set(asset.id, asset);
			return asset;
		},
		async getAsset(ownerUserId, id) {
			const asset = assets.get(id);
			return asset && asset.ownerUserId === ownerUserId ? asset : null;
		},
		async listAssets(ownerUserId, brandId) {
			return [...assets.values()].filter((asset) => asset.ownerUserId === ownerUserId && (!brandId || asset.brandId === brandId));
		},
		async deleteAsset(ownerUserId, id) {
			const asset = assets.get(id);
			if (asset && asset.ownerUserId === ownerUserId) assets.delete(id);
		},
		async saveLink(link) {
			const index = links.findIndex((row) => row.ownerUserId === link.ownerUserId && row.assetId === link.assetId && row.targetType === link.targetType && row.targetId === link.targetId);
			if (index >= 0) links[index] = link;
			else links.push(link);
			return link;
		},
		async listLinks(ownerUserId, targetType, targetId) {
			return links.filter((link) => link.ownerUserId === ownerUserId && link.targetType === targetType && link.targetId === targetId);
		},
		async listLinksForAsset(ownerUserId, assetId) {
			return links.filter((link) => link.ownerUserId === ownerUserId && link.assetId === assetId);
		},
		async removeLink(ownerUserId, assetId, targetType, targetId) {
			const index = links.findIndex((link) => link.ownerUserId === ownerUserId && link.assetId === assetId && link.targetType === targetType && link.targetId === targetId);
			if (index >= 0) links.splice(index, 1);
		},
		async saveCollection(collection) {
			collections.set(collection.id, collection);
			return collection;
		},
		async listCollections(ownerUserId, brandId) {
			return [...collections.values()].filter((row) => row.ownerUserId === ownerUserId && row.brandId === brandId);
		},
		async deleteCollection(ownerUserId, id) {
			const row = collections.get(id);
			if (row && row.ownerUserId === ownerUserId) collections.delete(id);
		},
		async saveSelectionSignal(signal) {
			signals.push(signal);
			return signal;
		},
		async listSelectionSignals(ownerUserId, brandId, limit = 500) {
			return signals
				.filter((row) => row.ownerUserId === ownerUserId && row.brandId === brandId)
				.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
				.slice(0, limit);
		},
		async saveArticle(article, options) {
			const previousRevisionId = savedRevisionIds.get(article.id);
			if (options?.expectedRevisionId && previousRevisionId && previousRevisionId !== options.expectedRevisionId) {
				throw new Error('The article changed after the preview. Preview the accepted changes again.');
			}
			articles.set(article.id, article);
			savedRevisionIds.set(article.id, article.workspace?.revision?.id ?? null);
			return article;
		},
		async getArticle(ownerUserId, id) {
			const article = articles.get(id);
			return article && article.ownerUserId === ownerUserId ? article : null;
		},
		async getArticleStatus(ownerUserId, id) {
			const article = articles.get(id);
			if (!article || article.ownerUserId !== ownerUserId) return null;
			return projectArticleStatus(article);
		},
		async listArticles(ownerUserId, brandId) {
			return [...articles.values()]
				.filter((article) => article.ownerUserId === ownerUserId && (!brandId || article.brandId === brandId))
				.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
		},
		async listArticleCards(ownerUserId, brandId) {
			const { toListItem } = await import('@/lib/articles/meta');
			return [...articles.values()]
				.filter((article) => article.ownerUserId === ownerUserId && (!brandId || article.brandId === brandId))
				.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
				.map(toListItem);
		},
		async deleteArticle(ownerUserId, id) {
			const article = articles.get(id);
			if (article && article.ownerUserId === ownerUserId) articles.delete(id);
		},
	};
}

let override: NativeContentStore | undefined;
let testStore: NativeContentStore | undefined;

export function setNativeContentStoreForTests(store?: NativeContentStore): void {
	override = store;
	if (!store) testStore = undefined;
}

export function getNativeContentStore(): NativeContentStore {
	if (override) return override;
	if (process.env.VITEST || process.env.NODE_ENV === 'test') {
		testStore ??= createMemoryNativeContentStore();
		return testStore;
	}
	return createSupabaseNativeContentStore();
}
