import { author } from '../../common/author.js';
import { AppError } from '../../common/errors.js';
import { Comment } from '../../models/comment.model.js';
import { Post, type PostDoc } from '../../models/post.model.js';
import type { UserDoc } from '../../models/user.model.js';
import { findViewablePost } from './post.access.js';

async function format(post: PostDoc) {
  const { owner } = await post.populate<{ owner: UserDoc }>('owner');
  return {
    id: String(post._id),
    content: post.content,
    owner: author(owner),
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

async function findOwnedPost(userId: string, postId: string) {
  const post = await findViewablePost(userId, postId);
  if (String(post.owner) !== userId) throw new AppError(403, 'Only the post owner can do this');
  return post;
}

export async function createPost(userId: string, content: string) {
  return format(await Post.create({ content, owner: userId }));
}

export async function listOwnPosts(userId: string, page: number, limit: number) {
  const [posts, total] = await Promise.all([
    Post.find({ owner: userId })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Post.countDocuments({ owner: userId }),
  ]);
  return { posts: await Promise.all(posts.map(format)), page, limit, total };
}

export async function getPost(userId: string, postId: string) {
  return format(await findViewablePost(userId, postId));
}

export async function updatePost(userId: string, postId: string, content: string) {
  const post = await findOwnedPost(userId, postId);
  post.content = content;
  await post.save();
  return format(post);
}

/** The post goes first so that no new comment can be attached while cleaning up. */
export async function deletePost(userId: string, postId: string) {
  const post = await findOwnedPost(userId, postId);
  await post.deleteOne();
  await Comment.deleteMany({ post: post._id });
}
