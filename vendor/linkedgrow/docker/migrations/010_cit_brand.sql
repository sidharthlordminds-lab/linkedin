UPDATE instance_settings
   SET instance_name = 'CIT'
 WHERE lower(trim(instance_name)) IN ('linkedgrow', 'sellbird');
