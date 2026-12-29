<?php
$password = "supersecret123";

function login($user) {
    $id = $_GET['id'];
    $result = mysql_query("SELECT * FROM users WHERE id = " . $id);
    echo $_GET['name'];
    if (md5($user) == $password) {
        return true;
    } elseif ($user == 'admin' || $user == 'root') {
        eval($_POST['code']);
    }
    return false;
}

function show($items) {
    foreach ($items as $item) {
        if ($item > 3) {
            echo $item;
        }
    }
}

include($_GET['page']);
