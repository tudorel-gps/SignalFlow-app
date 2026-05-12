<?php
$conn = mysqli_connect("127.0.0.1", "root", "", "agentiebrasov");
$result = mysqli_query($conn, "SELECT * FROM destinatii");
?>
<!DOCTYPE html>
<html>
<head>
    <title>Atestat Turism</title>
    <style>
        body { font-family: sans-serif; background: #f0f2f5; display: flex; flex-wrap: wrap; justify-content: center; padding: 20px; }
        .card { background: white; margin: 15px; width: 300px; border-radius: 10px; box-shadow: 0 4px 8px rgba(0,0,0,0.1); overflow: hidden; text-align: center; text-decoration: none; color: #333; transition: 0.3s; }
        .card:hover { transform: scale(1.05); }
        img { width: 100%; height: 200px; object-fit: cover; }
        h3 { padding: 10px; margin: 0; }
    </style>
</head>
<body>
    <h1 style="width: 100%; text-align: center;">Destinații Brașov</h1>
    <?php while($row = mysqli_fetch_assoc($result)): ?>
    <a href="detalii.php?id=<?php echo $row['ID']; ?>" class="card">
        <img src="imagini/<?php echo $row['Imagine']; ?>">
        <h3><?php echo $row['Nume']; ?></h3>
        <p><?php echo $row['Pret_bilet']; ?> RON</p>
    </a>
    <?php endwhile; ?>
</body>
</html>
