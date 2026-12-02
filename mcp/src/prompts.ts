// Built-in MCP prompts — one-click workflows for Claude Desktop, Grok Build (formerly Cursor),
// Claude Code, and other MCP clients that surface slash-command prompts.

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'

export const PROMPT_NAMES = [
  'make_card_deck',
  'make_poster',
  'markdown_to_cards',
  'html_to_editable_design',
] as const

export function registerDingcardPrompts(server: McpServer): void {
  server.registerPrompt(
    'make_card_deck',
    {
      title: 'Make a social card deck or slide deck',
      description: 'Turn a topic, article or rough notes into a checked, rendered multi-page DingCard deck.',
      argsSchema: {
        topic: z.string().describe('Topic, outline or source notes for the deck'),
        platform: z.string().optional().describe('Target format or platform, e.g. xhs (3:4), landscape (16:9), square (1:1), linkedin'),
        pages: z.string().optional().describe('Approximate page count, e.g. 5'),
        language: z.string().optional().describe('Output language (defaults to matching the topic language)'),
      },
    },
    ({ topic, platform, pages, language }) => ({
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            `Create a polished multi-page DingCard deck about:\n\n${topic}`,
            platform ? `Target platform/format: ${platform}.` : 'Pick the most fitting deck format (default 3:4 social cards unless slides/presentation is requested).',
            pages ? `Target length: around ${pages} pages (cover + inner pages + optional closing page).` : 'Choose a crisp 4–6 page structure (cover + inner pages + closing page).',
            language ? `Write all card copy in ${language}.` : 'Write all card copy in the same language as the input topic.',
            '',
            'Follow this DingCard workflow:',
            '1. Call list_templates(kind="deck") (filter by format if applicable), shortlist 2–3 candidates, and call list_templates(ids=[...]) to check their capacity.',
            '2. Draft concise, scannable slide content matching the template capacity (use data elements like chart/table/timeline/progress when numbers or steps are present) and call create_document_from_content.',
            '3. Call check_document(documentId, fix=true). Fix any remaining issues with apply_actions and re-check until clean.',
            '4. Call render_document(documentId, outputDir="./dingcard-out") and inspect the returned thumbnails.',
            '5. Summarize the files created and offer open_in_editor or share_document if the user wants to fine-tune or share.',
          ].join('\n'),
        },
      }],
    }),
  )

  server.registerPrompt(
    'make_poster',
    {
      title: 'Make a single-page poster or cover',
      description: 'Generate a single-page poster, cover, menu, certificate, or promo card using DingCard.',
      argsSchema: {
        brief: z.string().describe('What the poster is for, key headline, details, call-to-action, and any image path'),
        format: z.string().optional().describe('Preferred size id: xhs, story, square, landscape, wechat-cover, a4, a4-landscape, moments-grid, og, portrait-4x5'),
        language: z.string().optional().describe('Output language (defaults to matching the brief)'),
      },
    },
    ({ brief, format, language }) => ({
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            `Create a single-page DingCard poster from this brief:\n\n${brief}`,
            format ? `Preferred format: ${format}.` : 'Choose the best-fitting poster format for the brief.',
            language ? `Write all poster copy in ${language}.` : 'Keep the poster copy in the same language as the brief.',
            '',
            'Follow this DingCard workflow:',
            '1. Call list_templates(kind="poster") (optionally filter by format or q), shortlist 2–3 templates, and inspect posterCapacity via list_templates(ids=[...]).',
            '2. If the template needs a photo and none was provided, either call search_images to find a commercial-safe photo or rely on the template\'s text-only layout.',
            '3. Call create_poster_from_content with clean, concise copy (check summary.moved / unplaced / shrunk).',
            '4. Call check_document(documentId, fix=true), resolve any remaining issues via apply_actions, then call render_document(documentId, outputDir="./dingcard-out") and inspect the thumbnail.',
            '5. Report the output path and offer open_in_editor so the user can tweak anything in the browser editor.',
          ].join('\n'),
        },
      }],
    }),
  )

  server.registerPrompt(
    'markdown_to_cards',
    {
      title: 'Paginate Markdown long-read into cards',
      description: 'Render a Markdown article into paginated social cards using one of DingCard\'s built-in long-read looks.',
      argsSchema: {
        markdown: z.string().describe('Full Markdown article text (use --- for manual page breaks)'),
        platform: z.string().optional().describe('Platform preset: rednote (default), weibo, or twitter'),
        look: z.string().optional().describe('Look id or keyword (e.g. column, midnight, letter, swiss, journal, rice-paper)'),
      },
    },
    ({ markdown, platform, look }) => ({
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            'Turn the following Markdown article into a paginated set of DingCard social cards:',
            '',
            '```markdown',
            markdown,
            '```',
            '',
            `Platform preset: ${platform || 'rednote'}.`,
            look ? `Preferred look: ${look}.` : 'Pick a fitting Markdown look from list_templates (ids ending in -markdown).',
            '',
            'Follow this workflow:',
            '1. Call list_templates(q="markdown") or inspect the -markdown templates, then call create_document_from_template with the chosen -markdown templateId to get a valid Markdown document envelope.',
            '2. Replace source with the article above and set platformId (and profile if helpful).',
            '3. Call render_markdown(document, outputDir="./dingcard-out") and inspect the returned thumbnails to verify pagination and visual balance.',
          ].join('\n'),
        },
      }],
    }),
  )

  server.registerPrompt(
    'html_to_editable_design',
    {
      title: 'Convert custom HTML/CSS into an editable DingCard design',
      description: 'Design a bespoke layout in HTML/CSS and import it as an editable freeform DingCard document.',
      argsSchema: {
        brief: z.string().describe('Visual concept, layout structure, and copy to render'),
        size: z.string().optional().describe('Canvas size as WIDTHxHEIGHT in px, e.g. 1080x1440, 1200x630, 1920x1080'),
      },
    },
    ({ brief, size }) => ({
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: [
            `Design a bespoke editable DingCard graphic for:\n\n${brief}`,
            size ? `Canvas size: ${size} px.` : 'Default canvas size: 1080x1440 px (adjust if the brief calls for another ratio).',
            '',
            'Follow this workflow:',
            '1. Call get_guide("html-import") first to follow DingCard\'s HTML/CSS rules (one <section> per page with explicit px dimensions, built-in fonts, inline <svg>, data-name / data-group).',
            '2. Write self-contained HTML/CSS and call create_document_from_html.',
            '3. Review notes and returned thumbnails; run check_document(documentId, fix=true) and fix any layout issues via apply_actions or by refining the HTML.',
            '4. Render final outputs with render_document(documentId, outputDir="./dingcard-out") and offer open_in_editor so every element can be fine-tuned visually.',
          ].join('\n'),
        },
      }],
    }),
  )
}
