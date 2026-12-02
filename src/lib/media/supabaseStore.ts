import { getSupabaseService } from '@/lib/supabaseService';
import type { ArticleListItem } from '@/lib/articles/meta';
import type { ArticleRecord } from '@/lib/articles/types';
import type { AssetVisionAnalysis } from './assetVisionTypes';
import type { AssetCollectionRecord, AssetLink, AssetSelectionSignal, ContentAssetRecord } from './types';
import type { NativeContentStore } from './store';

function db() {
	return getSupabaseService();
}

function textValue(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

function assetFromRow(row: Record<string, unknown>): ContentAssetRecord {
	return {
		id: String(row.id),
		ownerUserId: String(row.owner_user_id),
		brandId: (row.brand_id as string | null) ?? undefined,
		assetType: row.asset_type as ContentAssetRecord['assetType'],
		sourceType: row.source_type as ContentAssetRecord['sourceType'],
		storageProvider: 'cloudinary',
		providerAssetId: (row.provider_asset_id as string | null) ?? undefined,
		url: (row.secure_url as string | null) ?? undefined,
		mimeType: (row.mime_type as string | null) ?? undefined,
		width: (row.width as number | null) ?? undefined,
		height: (row.height as number | null) ?? undefined,
		aspectRatio: (row.aspect_ratio as string | null) ?? undefined,
		fileSize: (row.file_size as number | null) ?? undefined,
		altText: (row.alt_text as string | null) ?? undefined,
		caption: (row.caption as string | null) ?? undefined,
		title: (row.title as string | null) ?? undefined,
		generationPrompt: (row.generation_prompt as string | null) ?? undefined,
		generationProvider: (row.generation_provider as string | null) ?? undefined,
		generationModel: (row.generation_model as string | null) ?? undefined,
		provenance: (row.provenance as Record<string, unknown>) ?? {},
		rightsNotes: (row.rights_notes as string | null) ?? undefined,
		libraryType: (row.library_type as ContentAssetRecord['libraryType']) ?? undefined,
		description: (row.description as string | null) ?? undefined,
		tags: (row.tags as string[] | null) ?? [],
		productFeature: (row.product_feature as string | null) ?? undefined,
		themeIds: (row.theme_ids as string[] | null) ?? [],
		verifiedReference: Boolean(row.verified_reference),
		referenceAllowed: Boolean(row.reference_allowed),
		approvalStatus: row.approval_status as ContentAssetRecord['approvalStatus'],
		visionAnalysis: (row.vision_analysis as AssetVisionAnalysis | null) ?? undefined,
		visionAnalysisStatus: (row.vision_analysis_status as ContentAssetRecord['visionAnalysisStatus']) ?? undefined,
		visionUserLocked: Boolean(row.vision_user_locked),
		collectionId: (row.collection_id as string | null) ?? undefined,
		sourceAttribution: (row.source_attribution as string | null) ?? undefined,
		searchEmbedding: Array.isArray(row.search_embedding) ? (row.search_embedding as number[]) : undefined,
		embeddingModel: (row.embedding_model as string | null) ?? undefined,
		embeddingUpdatedAt: (row.embedding_updated_at as string | null) ?? undefined,
		createdAt: String(row.created_at),
		updatedAt: String(row.updated_at),
	};
}

function collectionFromRow(row: Record<string, unknown>): AssetCollectionRecord {
	return {
		id: String(row.id),
		ownerUserId: String(row.owner_user_id),
		brandId: String(row.brand_id),
		name: String(row.name),
		parentId: (row.parent_id as string | null) ?? undefined,
		sortOrder: Number(row.sort_order ?? 0),
		createdAt: String(row.created_at),
		updatedAt: String(row.updated_at),
	};
}

function signalFromRow(row: Record<string, unknown>): AssetSelectionSignal {
	return {
		id: String(row.id),
		ownerUserId: String(row.owner_user_id),
		brandId: String(row.brand_id),
		assetId: (row.asset_id as string | null) ?? undefined,
		contentId: (row.content_id as string | null) ?? undefined,
		channel: (row.channel as string | null) ?? undefined,
		signalType: row.signal_type as AssetSelectionSignal['signalType'],
		weight: Number(row.weight ?? 0),
		note: (row.note as string | null) ?? undefined,
		createdAt: String(row.created_at),
	};
}

function linkFromRow(row: Record<string, unknown>): AssetLink {
	return {
		id: String(row.id),
		ownerUserId: String(row.owner_user_id),
		assetId: String(row.asset_id),
		targetType: row.target_type as AssetLink['targetType'],
		targetId: String(row.target_id),
		role: (row.role as string | null) ?? undefined,
		matchReason: (row.match_reason as string | null) ?? undefined,
		selectionPath: (row.selection_path as AssetLink['selectionPath']) ?? undefined,
		selectionReason: (row.selection_reason as string | null) ?? undefined,
		createdAt: String(row.created_at),
	};
}

export function createSupabaseNativeContentStore(): NativeContentStore {
	return {
		async saveAsset(asset) {
			const { error } = await db().from('content_assets').upsert({
				id: asset.id,
				owner_user_id: asset.ownerUserId,
				brand_id: asset.brandId ?? null,
				asset_type: asset.assetType,
				source_type: asset.sourceType,
				storage_provider: asset.storageProvider,
				provider_asset_id: asset.providerAssetId ?? null,
				secure_url: asset.url ?? null,
				mime_type: asset.mimeType ?? null,
				width: asset.width ?? null,
				height: asset.height ?? null,
				aspect_ratio: asset.aspectRatio ?? null,
				file_size: asset.fileSize ?? null,
				alt_text: asset.altText ?? null,
				caption: asset.caption ?? null,
				title: asset.title ?? null,
				generation_prompt: asset.generationPrompt ?? null,
				generation_provider: asset.generationProvider ?? null,
				generation_model: asset.generationModel ?? null,
				provenance: asset.provenance,
				rights_notes: asset.rightsNotes ?? null,
				library_type: asset.libraryType ?? null,
				description: asset.description ?? null,
				tags: asset.tags ?? [],
				product_feature: asset.productFeature ?? null,
				theme_ids: asset.themeIds ?? [],
				verified_reference: asset.verifiedReference ?? false,
				reference_allowed: asset.referenceAllowed ?? false,
				approval_status: asset.approvalStatus,
				vision_analysis: asset.visionAnalysis ?? null,
				vision_analysis_status: asset.visionAnalysisStatus ?? null,
				vision_user_locked: asset.visionUserLocked ?? false,
				collection_id: asset.collectionId ?? null,
				source_attribution: asset.sourceAttribution ?? null,
				search_embedding: asset.searchEmbedding ?? null,
				embedding_model: asset.embeddingModel ?? null,
				embedding_updated_at: asset.embeddingUpdatedAt ?? null,
				created_at: asset.createdAt,
				updated_at: asset.updatedAt,
			});
			if (error) throw new Error(error.message);
			return asset;
		},
		async getAsset(ownerUserId, id) {
			const { data, error } = await db().from('content_assets').select('*').eq('owner_user_id', ownerUserId).eq('id', id).maybeSingle();
			if (error) throw new Error(error.message);
			return data ? assetFromRow(data as Record<string, unknown>) : null;
		},
		async listAssets(ownerUserId, brandId) {
			let query = db().from('content_assets').select('*').eq('owner_user_id', ownerUserId);
			if (brandId) query = query.eq('brand_id', brandId);
			const { data, error } = await query;
			if (error) throw new Error(error.message);
			return (data ?? []).map((row) => assetFromRow(row as Record<string, unknown>));
		},
		async deleteAsset(ownerUserId, id) {
			const { error } = await db().from('content_assets').delete().eq('owner_user_id', ownerUserId).eq('id', id);
			if (error) throw new Error(error.message);
		},
		async saveLink(link) {
			const { error } = await db().from('content_asset_links').upsert({
				id: link.id,
				owner_user_id: link.ownerUserId,
				asset_id: link.assetId,
				target_type: link.targetType,
				target_id: link.targetId,
				role: link.role ?? null,
				match_reason: link.matchReason ?? null,
				selection_path: link.selectionPath ?? null,
				selection_reason: link.selectionReason ?? null,
				created_at: link.createdAt,
			});
			if (error) throw new Error(error.message);
			return link;
		},
		async listLinks(ownerUserId, targetType, targetId) {
			const { data, error } = await db()
				.from('content_asset_links')
				.select('*')
				.eq('owner_user_id', ownerUserId)
				.eq('target_type', targetType)
				.eq('target_id', targetId);
			if (error) throw new Error(error.message);
			return (data ?? []).map(linkFromRow);
		},
		async listLinksForAsset(ownerUserId, assetId) {
			const { data, error } = await db().from('content_asset_links').select('*').eq('owner_user_id', ownerUserId).eq('asset_id', assetId);
			if (error) throw new Error(error.message);
			return (data ?? []).map(linkFromRow);
		},
		async removeLink(ownerUserId, assetId, targetType, targetId) {
			const { error } = await db()
				.from('content_asset_links')
				.delete()
				.eq('owner_user_id', ownerUserId)
				.eq('asset_id', assetId)
				.eq('target_type', targetType)
				.eq('target_id', targetId);
			if (error) throw new Error(error.message);
		},
		async saveCollection(collection) {
			const { error } = await db().from('asset_collections').upsert({
				id: collection.id,
				owner_user_id: collection.ownerUserId,
				brand_id: collection.brandId,
				name: collection.name,
				parent_id: collection.parentId ?? null,
				sort_order: collection.sortOrder,
				created_at: collection.createdAt,
				updated_at: collection.updatedAt,
			});
			if (error) throw new Error(error.message);
			return collection;
		},
		async listCollections(ownerUserId, brandId) {
			const { data, error } = await db()
				.from('asset_collections')
				.select('*')
				.eq('owner_user_id', ownerUserId)
				.eq('brand_id', brandId)
				.order('sort_order', { ascending: true });
			if (error) throw new Error(error.message);
			return (data ?? []).map((row) => collectionFromRow(row as Record<string, unknown>));
		},
		async deleteCollection(ownerUserId, id) {
			const { error } = await db().from('asset_collections').delete().eq('owner_user_id', ownerUserId).eq('id', id);
			if (error) throw new Error(error.message);
		},
		async saveSelectionSignal(signal) {
			const { error } = await db().from('asset_selection_signals').insert({
				id: signal.id,
				owner_user_id: signal.ownerUserId,
				brand_id: signal.brandId,
				asset_id: signal.assetId ?? null,
				content_id: signal.contentId ?? null,
				channel: signal.channel ?? null,
				signal_type: signal.signalType,
				weight: signal.weight,
				note: signal.note ?? null,
				created_at: signal.createdAt,
			});
			if (error) throw new Error(error.message);
			return signal;
		},
		async listSelectionSignals(ownerUserId, brandId, limit = 500) {
			const { data, error } = await db()
				.from('asset_selection_signals')
				.select('*')
				.eq('owner_user_id', ownerUserId)
				.eq('brand_id', brandId)
				.order('created_at', { ascending: false })
				.limit(limit);
			if (error) throw new Error(error.message);
			return (data ?? []).map((row) => signalFromRow(row as Record<string, unknown>));
		},
		async saveArticle(article, options) {
			const row = {
				id: article.id,
				owner_user_id: article.ownerUserId,
				brand_id: article.brandId,
				status: article.status,
				title: article.title,
				slug: article.slug,
				document: article,
				updated_at: article.updatedAt,
				created_at: article.createdAt,
				publish_at: article.publishAt ?? article.workspace?.schedule.publishAt ?? null,
				destination_id: article.workspace?.destinationId ?? article.publishDestination ?? null,
				external_id: article.workspace?.externalId ?? article.workspace?.cms.externalId ?? null,
				archived_at: article.library?.archivedAt ?? null,
			};
			if (options?.expectedRevisionId) {
				const { data, error } = await db()
					.from('articles')
					.update(row)
					.eq('id', article.id)
					.eq('owner_user_id', article.ownerUserId)
					.filter('document->workspace->revision->>id', 'eq', options.expectedRevisionId)
					.select('id');
				if (error) throw new Error(error.message);
				if (!data?.length) throw new Error('The article changed after the preview. Preview the accepted changes again.');
				return article;
			}
			const { error } = await db().from('articles').upsert(row);
			if (error && /publish_at|destination_id|external_id|archived_at/.test(error.message)) {
				const base = {
					id: row.id,
					owner_user_id: row.owner_user_id,
					brand_id: row.brand_id,
					status: row.status,
					title: row.title,
					slug: row.slug,
					document: row.document,
					updated_at: row.updated_at,
					created_at: row.created_at,
				};
				const retry = await db().from('articles').upsert(base);
				if (retry.error) throw new Error(retry.error.message);
				return article;
			}
			if (error) throw new Error(error.message);
			return article;
		},
		async getArticle(ownerUserId, id) {
			const { data, error } = await db().from('articles').select('document').eq('owner_user_id', ownerUserId).eq('id', id).maybeSingle();
			if (error) throw new Error(error.message);
			return (data?.document as ArticleRecord | undefined) ?? null;
		},
		async getArticleStatus(ownerUserId, id) {
			const { data, error } = await db()
				.from('articles')
				.select('updated_at, revision_id:document->workspace->revision->>id, revision_number:document->workspace->revision->>number, generation_status:document->workspace->generation->>status, generation_stage:document->workspace->generation->>stage, revision_job_status:document->workspace->revisionJob->>status, revision_job_stage:document->workspace->revisionJob->>stage')
				.eq('owner_user_id', ownerUserId)
				.eq('id', id)
				.maybeSingle();
			if (error) throw new Error(error.message);
			if (!data) return null;
			const revisionNumber = data.revision_number === null || data.revision_number === undefined || data.revision_number === '' ? null : Number(data.revision_number);
			return {
				updatedAt: String(data.updated_at),
				revisionId: data.revision_id ? String(data.revision_id) : null,
				revisionNumber: revisionNumber !== null && Number.isFinite(revisionNumber) ? revisionNumber : null,
				generationStatus: data.generation_status ? String(data.generation_status) : null,
				generationStage: data.generation_stage ? String(data.generation_stage) : null,
				revisionJobStatus: data.revision_job_status ? String(data.revision_job_status) : null,
				revisionJobStage: data.revision_job_stage ? String(data.revision_job_stage) : null,
			};
		},
		async listArticles(ownerUserId, brandId) {
			let query = db().from('articles').select('document').eq('owner_user_id', ownerUserId).order('updated_at', { ascending: false });
			if (brandId) query = query.eq('brand_id', brandId);
			const { data, error } = await query;
			if (error) throw new Error(error.message);
			return (data ?? []).map((row) => row.document as ArticleRecord);
		},
		async listArticleCards(ownerUserId, brandId) {
			let query = db().from('articles').select('id, brand_id, updated_at, title:document->>title, topic:document->>topic, status:document->>status, word_count:document->>wordCount, destination:document->workspace->>destinationId, content_type:document->workspace->>contentType, schedule_status:document->workspace->schedule->>status, working_title:document->workspace->>workingTitle, assigned_model:document->workspace->>assignedModel, assigned_role:document->workspace->>assignedModelRole, editorial_status:document->workspace->editorial->>status, generation_status:document->workspace->generation->>status, generation_error:document->workspace->generation->>error, revision_number:document->workspace->revision->>number, cms_last_sync:document->workspace->cms->>lastSyncAt, cms_last_error:document->workspace->cms->>lastError, approval_status:document->approval->>status, archived_at:document->library->>archivedAt, canonical_url:document->library->>canonicalUrl, publication_url:document->publication->>url, publication_state:document->library->publication->>state, publication_error:document->library->publication->>error, local_changes:document->workspace->cms->sync->>localChangesPending, cms_state:document->workspace->cms->sync->>state, remote_status:document->workspace->cms->>remoteStatus, category:document->categories->>0').eq('owner_user_id', ownerUserId).order('updated_at', { ascending: false });
			if (brandId) query = query.eq('brand_id', brandId);
			const { data, error } = await query;
			if (error) throw new Error(error.message);
			return (data ?? []).map((row) => {
				const schedule = textValue(row.schedule_status);
				const approval = textValue(row.approval_status);
				const archivedAt = textValue(row.archived_at) || null;
				return {
					id: String(row.id),
					brandId: String(row.brand_id),
					title: textValue(row.title) || textValue(row.working_title) || textValue(row.topic) || 'Untitled article',
					destination: textValue(row.destination) || null,
					category: textValue(row.category) || null,
					contentType: textValue(row.content_type) || 'article',
					status: textValue(row.status),
					scheduleStatus: schedule,
					wordCount: Number(row.word_count ?? 0) || 0,
					updatedAt: row.updated_at ? String(row.updated_at) : '',
					assignedModel: textValue(row.assigned_model) || textValue(row.assigned_role) || null,
					editorialStatus: textValue(row.editorial_status),
					publishedUrl: textValue(row.publication_url) || null,
					generationStatus: textValue(row.generation_status) || 'idle',
					generationError: textValue(row.generation_error) || null,
					revisionNumber: row.revision_number == null || row.revision_number === '' ? null : Number(row.revision_number),
					submittedToCms: Boolean(row.cms_last_sync) && !row.cms_last_error,
					approved: approval === 'approved',
					archivedAt,
					contentStage: archivedAt ? 'archived' : textValue(row.status),
					canonicalUrl: textValue(row.canonical_url) || textValue(row.publication_url) || null,
					publicationPhase: textValue(row.publication_state) || (schedule === 'scheduled' || schedule === 'due' ? 'scheduled' : approval === 'approved' ? 'approved' : 'ready_for_approval'),
					publicationError: textValue(row.publication_error) || null,
					localChangesPending: String(row.local_changes) === 'true',
					cmsState: textValue(row.cms_state) || textValue(row.remote_status) || null,
				} as ArticleListItem;
			});
		},
		async deleteArticle(ownerUserId, id) {
			const { error } = await db().from('articles').delete().eq('owner_user_id', ownerUserId).eq('id', id);
			if (error) throw new Error(error.message);
		},
	};
}
