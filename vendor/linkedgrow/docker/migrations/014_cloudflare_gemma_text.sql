UPDATE users
SET cloudflare_model = '@cf/google/gemma-4-26b-a4b-it'
WHERE cloudflare_model = '@cf/meta/llama-3.1-8b-instruct';
