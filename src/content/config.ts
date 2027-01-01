import { defineCollection, z } from "astro:content";

const postsCollection = defineCollection({
	schema: z.object({
		title: z.string(),
        sample: z.boolean().default(false),
		published: z.date(),
		updated: z.date().optional(),
		draft: z.boolean().optional().default(false),
		description: z.string().optional().default(""),
		image: z.string().optional().default(""),
		autoCover: z.boolean().optional(),
		featured: z.boolean().optional().default(false),
		tags: z.array(z.string().trim().min(1)).optional().default([]),
		series: z.string().optional(),
		category: z.string().optional().nullable().default(""),
		lang: z.string().optional().default(""),

		/* For internal use */
		prevTitle: z.string().default(""),
		prevSlug: z.string().default(""),
		nextTitle: z.string().default(""),
		nextSlug: z.string().default(""),
	}),
});
const repository = z.string().regex(/^[\w.-]+\/[\w.-]+$/);
const specCollection = defineCollection({
	schema: z.object({
        badges: z.array(z.string()).default([]),
        school: z.object({
            name: z.string(), initials: z.string(), expansion: z.string(),
            alternate: z.string().optional(),
        }).optional(),
        city: z.object({name: z.string(), zone: z.string()}).optional(),
        // 只写仓库名时仍使用 GitHub 的简介和头像。
        githubProjects: z.array(z.union([
            repository,
            z.object({repo: repository, summary: z.string(), icon: z.string().optional()}),
        ])).default([]),
        projectsTitle: z.string().optional(),
        projects: z.array(z.object({
            title: z.string(), description: z.string(), url: z.string().url().or(z.string().regex(/^\/(?!\/)/)),
            icon: z.string().default("fa6-solid:code"),
        })).default([]),
    }),
});
export const collections = {
	posts: postsCollection,
	spec: specCollection,
};
